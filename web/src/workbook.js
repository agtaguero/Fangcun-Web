// A bounded subset of Office Open XML. No macros, external relationships or formula evaluation.
const Workbook = (() => {
  'use strict';
  const utf8 = new TextEncoder();
  const decode = bytes => new TextDecoder('utf-8', {
    fatal: true
  }).decode(bytes);
  const check = (condition, msg = '工作簿结构异常，请另存为标准 XLSX 或 CSV。') => {
    if (!condition) throw new Error(msg);
  };
  const crcTable = Uint32Array.from({
    length: 256
  }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n & 1) ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  function crc(bytes) {
    let n = -1;
    for (const b of bytes) n = crcTable[(n ^ b) & 255] ^ (n >>> 8);
    return (n ^ -1) >>> 0;
  }

  function zip(entries) {
    const head = [],
      index = [];
    let offset = 0,
      length = 0;
    for (const [path, content] of Object.entries(entries)) {
      const name = utf8.encode(path),
        bytes = utf8.encode(content),
        sum = crc(bytes);
      const local = new DataView(new ArrayBuffer(30)),
        record = new DataView(new ArrayBuffer(46));
      for (const [view, n] of [
          [local, 0],
          [record, 6]
        ]) {
        view.setUint32(0, n ? 0x02014b50 : 0x04034b50, true);
        if (n) view.setUint16(4, 20, true);
        view.setUint16(4 + (n ? 2 : 0), 20, true);
        const p = n ? 2 : 0;
        view.setUint16(12 + p, 33, true);
        view.setUint32(14 + p, sum, true);
        view.setUint32(18 + p, bytes.length, true);
        view.setUint32(22 + p, bytes.length, true);
        view.setUint16(26 + p, name.length, true);
      }
      record.setUint32(42, offset, true);
      head.push(local, name, bytes);
      index.push(record, name);
      offset += 30 + name.length + bytes.length;
      length += 46 + name.length;
      check(offset <= 110000000, '导出文件过大，请减少数据或下载 CSV。');
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, index.length / 2, true);
    end.setUint16(10, index.length / 2, true);
    end.setUint32(12, length, true);
    end.setUint32(16, offset, true);
    return new Blob([...head, ...index, end], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  function directory(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      u = i => v.getUint16(i, true),
      w = i => v.getUint32(i, true);
    let tail = bytes.length - 22;
    while (tail >= Math.max(0, bytes.length - 65557) && w(tail) !== 0x06054b50) tail--;
    check(tail >= 0 && w(tail) === 0x06054b50 && u(tail + 10) <= 1500);
    let p = w(tail + 16),
      total = 0;
    const index = new Map();
    for (let i = 0; i < u(tail + 10); i++) {
      check(w(p) === 0x02014b50 && !(u(p + 8) & 1), '无法打开加密或损坏的 Excel。');
      const name = decode(bytes.slice(p + 46, p + 46 + u(p + 28)));
      check(!index.has(name));
      const size = w(p + 24);
      total += size;
      check(total <= 40000000, 'Excel 解压后超过 40 MB，请拆分。');
      index.set(name, {
        size,
        offset: w(p + 42),
        compressed: w(p + 20),
        mode: u(p + 10),
        checksum: w(p + 16)
      });
      p += 46 + u(p + 28) + u(p + 30) + u(p + 32);
    }
    async function xml(path) {
      check(index.has(path));
      const {
        size,
        offset,
        compressed,
        mode,
        checksum
      } = index.get(path);
      check(w(offset) === 0x04034b50 && [0, 8].includes(mode));
      const start = offset + 30 + u(offset + 26) + u(offset + 28);
      check(start + compressed <= bytes.length);
      let content = bytes.subarray(start, start + compressed);
      if (mode === 8) {
        let decoder;
        try {
          decoder = new DecompressionStream('deflate-raw');
        } catch {
          check(false, '当前浏览器无法解压 XLSX，请升级或将表格另存为 CSV。');
        }
        const reader = new Blob([content]).stream().pipeThrough(decoder).getReader();
        const out = new Uint8Array(size);
        let pos = 0;
        while (true) {
          const {
            done,
            value
          } = await reader.read();
          if (done) break;
          if (pos + value.length > size) {
            await reader.cancel();
            check(false);
          }
          out.set(value, pos);
          pos += value.length;
        }
        check(pos === size);
        content = out;
      }
      check(content.length === size && crc(content) === checksum);
      const s = decode(content);
      check(!/<!DOCTYPE|<!ENTITY/i.test(s), 'Excel 中有不支持的 XML 声明。');
      const doc = new DOMParser().parseFromString(s, 'application/xml');
      check(!doc.querySelector('parsererror'));
      return doc;
    }
    return {
      xml,
      has: p => index.has(p)
    };
  }
  const nodes = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));
  const text = node => nodes(node, 't').map(el => el.textContent).join('');
  const base = 'http://schemas.openxmlformats.org/';
  const rel = base + 'officeDocument/2006/relationships';
  const main = base + 'spreadsheetml/2006/main';
  const pkg = base + 'package/2006/relationships';
  const pre = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  async function workbook(bytes, name) {
    const {
      xml,
      has
    } = directory(bytes);
    const doc = await xml('xl/workbook.xml'),
      refs = await xml('xl/_rels/workbook.xml.rels');
    const sheets = new Map();
    for (const sheet of nodes(doc, 'sheet')) {
      const id = sheet.getAttributeNS(rel, 'id') || sheet.getAttribute('r:id');
      const ref = nodes(refs, 'Relationship').find(el => el.getAttribute('Id') === id);
      if (!ref || !ref.getAttribute('Type')?.endsWith('/worksheet')) continue;
      const path = ref.getAttribute('Target').replace(/^\/xl\//, '');
      check(!ref.hasAttribute('TargetMode') && /^worksheets\/[^/]+\.xml$/.test(path));
      sheets.set(sheet.getAttribute('name'), 'xl/' + path);
    }
    check(sheets.size > 0);
    const strings = has('xl/sharedStrings.xml') ? nodes(await xml('xl/sharedStrings.xml'), 'si').map(
      text) : [];
    const formats = [];
    if (has('xl/styles.xml')) {
      const styles = await xml('xl/styles.xml');
      const fmt = new Map(nodes(styles, 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute(
        'formatCode')]));
      const xf = nodes(styles, 'cellXfs')[0];
      if (xf)
        for (const el of nodes(xf, 'xf')) formats.push(fmt.get(el.getAttribute('numFmtId')) || '');
    }
    const names = Array.from(sheets.keys());
    async function read(sheet = names[0]) {
      check(sheets.has(sheet), '找不到工作表「' + sheet + '」。');
      const root = await xml(sheets.get(sheet)),
        table = Ledger.table(name, sheet);
      let last = 0;
      for (const row of nodes(root, 'row')) {
        const no = Number(row.getAttribute('r') || last + 1),
          fields = [];
        check(no > last && Number.isInteger(no));
        last = no;
        for (const c of nodes(row, 'c')) {
          const addr = c.getAttribute('r') || '';
          const letters = /^([A-Z]{1,3})\d+$/.exec(addr)?.[1];
          const i = letters ? [...letters].reduce((v, ch) => v * 26 + ch.charCodeAt(0) - 64, 0) - 1 :
            fields.length;
          check(i >= fields.length && i < 256, '工作表超过 256 列或单元格顺序异常。');
          while (fields.length < i) fields.push('');
          const type = c.getAttribute('t');
          let value = nodes(c, 'v')[0]?.textContent ?? '';
          check(!nodes(c, 'f').length || value !== '', addr + ' 的公式缺少结果，请先在 Excel 中重新计算并保存。');
          check(type !== 'e', addr + ' 含 Excel 错误值。');
          if (type === 's') {
            check(/^\d+$/.test(value) && strings[+value] !== undefined);
            value = strings[+value];
          } else if (type === 'inlineStr') value = text(c);
          else if (type === 'b') value = value === '1' ? 'True' : 'False';
          else if (!type || type === 'n') {
            const f = formats[Number(c.getAttribute('s'))] || '';
            if (/^0{2,30}$/.test(f) && /^\d+$/.test(value)) value = value.padStart(f.length, '0');
          }
          fields.push(value);
        }
        table.add(fields, no);
      }
      return table.finish();
    }
    return {
      name,
      names,
      read
    };
  }
  async function open(file) {
    check(file.size <= 15000000, '单文件最多 15 MB，请拆分后处理。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.xlsx$/i.test(file.name)) return workbook(bytes, file.name);
    check(/\.(csv|tsv)$/i.test(file.name), '请选择 CSV、TSV 或 XLSX 格式的表格。');
    const t = Ledger.parseCSV(Ledger.decode(bytes), file.name);
    return {
      name: file.name,
      names: [],
      read: async () => t
    };
  }

  function column(i) {
    let s = '';
    for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
    return s;
  }
  const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/\r/g, '&#13;');

  function xmlSheet(rows) {
    const cols = rows[0].map((v, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (i ===
      0 ? 27 : Math.max(17, v.length * 2 + 5)) + '" customWidth="1"/>').join('');
    const lines = rows.map((row, r) => {
      const cells = row.map((v, i) => {
        if (v == null) return '';
        const a = '<c r="' + column(i) + (r + 1) + '"';
        if (typeof v === 'number') return a + '><v>' + v + '</v></c>';
        const s = Ledger.plain(v);
        if (typeof v === 'bigint' && s.replace(/[.\-]/g, '').length <= 15) return a +
          ' s="2"><v>' + s + '</v></c>';
        return a + ' t="inlineStr" s="' + (r ? 0 : 1) + '"><is><t xml:space="preserve">' + escape(
          s) + '</t></is></c>';
      }).join('');
      return '<row r="' + (r + 1) + '"' + (r ? '' : ' ht="26" customHeight="1"') + '>' + cells +
        '</row>';
    });
    return pre + '<worksheet xmlns="' + main +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      cols + '</cols><sheetData>' + lines.join('') + '</sheetData><autoFilter ref="A1:' + column(rows[0]
        .length - 1) + rows.length + '"/></worksheet>';
  }

  function write(sheets) {
    const entries = {},
      names = Object.keys(sheets);
    let types = '',
      refs = '',
      tabs = '';

    function add(id, path, type, mime) {
      refs += '<Relationship Id="rId' + id + '" Type="' + rel + '/' + type + '" Target="' + path + '"/>';
      types += '<Override PartName="/xl/' + path +
        '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' + mime + '+xml"/>';
    }
    names.forEach((name, i) => {
      const id = i + 1,
        path = 'worksheets/sheet' + id + '.xml';
      tabs += '<sheet name="' + escape(name) + '" sheetId="' + id + '" r:id="rId' + id + '"/>';
      add(id, path, 'worksheet', 'worksheet');
      entries['xl/' + path] = xmlSheet(sheets[name]);
    });
    add(names.length + 1, 'styles.xml', 'styles', 'styles');
    entries['xl/styles.xml'] = pre + '<styleSheet xmlns="' + main +
      '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5946DB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    entries['xl/workbook.xml'] = pre + '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets>' +
      tabs + '</sheets></workbook>';
    entries['xl/_rels/workbook.xml.rels'] = pre + '<Relationships xmlns="' + pkg + '">' + refs +
      '</Relationships>';
    entries['_rels/.rels'] = pre + '<Relationships xmlns="' + pkg + '"><Relationship Id="rId1" Type="' +
      rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    entries['[Content_Types].xml'] = pre + '<Types xmlns="' + base +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      types + '</Types>';
    return zip(entries);
  }
  return {
    open,
    write
  };
})();
if (typeof module !== 'undefined') module.exports = Workbook;
