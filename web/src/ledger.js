// Currency values are signed BigInt cents throughout. Counts are ordinary integers.
const Ledger = (() => {
  'use strict';
  const statuses = ['仅左表', '仅右表', '金额不符', '笔数不符', '金额和笔数不符', '一致'];
  const fail = msg => {
    throw new Error(msg);
  };
  const clean = value => String(value ?? '').trim();
  const magnitude = n => n < 0n ? -n : n;
  const plain = n => typeof n === 'bigint' ?
    (n < 0n ? '-' : '') + String(magnitude(n) / 100n) + '.' + String(magnitude(n) % 100n).padStart(2,
    '0') :
    String(n ?? '');
  const normalized = s => clean(s).replace(/[０-９，．＋－（）％＄]/g, c => String.fromCharCode(c.charCodeAt(0) -
      65248))
    .replace(/−/g, '-').replace(/￥/g, '¥').replace(/[\u00a0\u202f\u3000]/g, ' ');

  function money(value, where = '金额') {
    let s = normalized(value);
    const wrapped = s.startsWith('(') && s.endsWith(')');
    if (wrapped) s = s.slice(1, -1).trim();
    const m = s.length <= 128 &&
      /^([+-]?) *(?:(?:人民币|CNY|RMB|USD|EUR|HKD) *)?(?:(?:HK\$|[¥$€£]) *)?([+-]?) *((?:\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))? *(?:元|圆|人民币|美元|CNY|RMB|USD|EUR|HKD)?(-?)$/i
      .exec(s);
    if (!m || Number(wrapped) + m[1].length + m[2].length + m[5].length > 1) {
      fail(where + '的「' + (clean(value).slice(0, 32) || '空白') + '」不是有效金额。');
    }
    const [integer, fraction = ''] = m[3].replace(/[, ]/g, '').split('.');
    const power = 2 + Number(m[4] || 0) - fraction.length;
    if (Math.abs(power) > 128) fail(where + '超出支持范围。');
    const digits = BigInt(integer + fraction),
      scale = 10n ** BigInt(Math.abs(power));
    if (power < 0 && digits % scale !== 0n) fail(where + '包含不足一分的金额，请先确认舍入规则。');
    const result = power < 0 ? digits / scale : digits * scale;
    if (result >= 10n ** 27n) fail(where + '超出支持范围。');
    return wrapped || m[1] + m[2] + m[5] === '-' ? -result : result;
  }

  function percent(value) {
    const s = (normalized(value) || '0').replace(/%$/, '').trim();
    if (!/^(?:\d{1,3}(?:\.\d{1,6})?|\.\d{1,6})$/.test(s) || Number(s) > 100)
      fail('手续费率应在 0% 到 100% 之间，最多 6 位小数。');
    const [a, b = ''] = s.split('.');
    return BigInt(a + b.padEnd(6, '0'));
  }
  const fee = (cents, rate) => (cents < 0n ? -1n : 1n) * ((magnitude(cents) * rate + 50000000n) /
    100000000n);

  function decode(bytes) {
    const [a, b] = bytes;
    const enc = a === 255 && b === 254 ? 'utf-16le' : a === 254 && b === 255 ? 'utf-16be' : 'utf-8';
    const read = label => new TextDecoder(label, {
      fatal: true
    }).decode(bytes);
    try {
      return read(enc);
    } catch {
      try {
        if (enc === 'utf-8') return read('gb18030');
      } catch {}
      fail('文件编码无法识别，请另存为 UTF-8。');
    }
  }
  // Follow one-based logical document rows, including skipped blank rows.
  function table(name, sheet = 'CSV') {
    const header = [],
      rows = [];

    function add(fields, no) {
      if (no > 100001 || fields.length > 256 || (rows.length + 1) * header.length > 600000)
        fail(name + '过大。单表最多 10 万行、256 列和 60 万个单元格。');
      if (!fields.some(clean)) return;
      if (fields.some(v => v.length > 32767 || /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(v)))
        fail(name + ' 第 ' + no + ' 行存在异常字符，或单元格超过 32767 字符。');
      if (!header.length) {
        header.push(...fields.map(clean));
        while (!header.at(-1)) header.pop();
        if (header.includes('') || new Set(header).size !== header.length) fail(name + ' 表头有空白或重复的列名。');
      } else {
        if (fields.slice(header.length).some(clean)) fail(name + ' 第 ' + no + ' 行列数超过表头。');
        rows.push({
          no,
          cells: header.map((_, i) => fields[i] ?? '')
        });
      }
    }

    function finish() {
      if (!header.length || !rows.length) fail(name + ' 需要表头和至少一行数据。');
      return {
        name,
        sheet,
        header,
        rows
      };
    }
    return {
      add,
      finish
    };
  }

  function parseCSV(text, name = '表格.csv') {
    text = text.replace(/^\uFEFF/, '');
    const t = table(name),
      counts = new Map([
        [',', 0],
        ['\t', 0],
        [';', 0]
      ]);
    let quoted = false,
      started = false;
    for (const ch of text) {
      if (ch === '"') quoted = !quoted;
      if (!quoted && /[\r\n]/.test(ch) && started) break;
      if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
      if (ch.trim()) started = true;
    }
    const sep = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    let fields = [],
      field = '',
      no = 1,
      closed = false;
    quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else if (c === undefined) fail(name + ' 第 ' + no + ' 行的双引号未闭合。');
        else field += c;
      } else if (c === sep || c === '\r' || c === '\n' || c === undefined) {
        fields.push(field);
        if (fields.length > 256) fail(name + ' 超过 256 列。');
        field = '';
        closed = false;
        if (c !== sep) {
          if (fields.length > 1 || fields[0]) t.add(fields, no);
          fields = [];
          no++;
          if (c === '\r' && text[i + 1] === '\n') i++;
        }
      } else if (closed) fail(name + ' 第 ' + no + ' 行引号后有多余字符。');
      else if (c === '"' && !field) quoted = true;
      else field += c;
      if (field.length > 32767) fail(name + ' 第 ' + no + ' 行的单元格过长。');
    }
    return t.finish();
  }

  function csv(rows) {
    function cell(value) {
      let s = plain(value);
      if (typeof value === 'string' && (/^[\s\u0000-\u001f\u200b-\u200f]*[=+\-@＝＋－＠]/u.test(s) ||
          /^[\t\r\n]/.test(s))) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  function extra(header, ...fields) {
    const h = [...header];
    for (const f of fields) {
      let i = 2,
        name = f;
      while (h.includes(name)) name = f + '_' + i++;
      h.push(name);
    }
    return h;
  }

  function keys(t, value) {
    if (Array.isArray(value)) return value;
    const v = clean(value);
    return !v ? [t.header[0]] : t.header.includes(v) ? [v] : v.split(/[,，\n]/).map(clean).filter(Boolean);
  }

  function column(t, k) {
    const i = t.header.indexOf(k);
    if (i < 0) fail(t.name + ' 找不到「' + k + '」列，请核对列名。');
    return i;
  }
  const defaults = {
    left_key: '',
    right_key: '',
    left_amount: '',
    right_amount: '',
    fee_rate: '0',
    tolerance: '0',
    trace: false,
    sheet: '',
    right_sheet: ''
  };

  function flow(raw) {
    const step = raw?.steps?.[0];
    if (raw?.steps?.length !== 1 || step?.id !== 'sheet_reconcile' || typeof step.options !== 'object' ||
      !step.options)
      fail('请导入仅含一步「两表对账」的方寸工作流 JSON。');
    const o = {
      ...defaults
    };
    for (const [k, v] of Object.entries(step.options)) {
      if (!Object.hasOwn(o, k) || typeof v !== typeof o[k] || (typeof v === 'string' && v.length > 8192))
        fail('不支持的工作流参数「' + k + '」。');
      o[k] = v;
    }
    percent(o.fee_rate);
    if (money(o.tolerance || '0') < 0n) fail('金额容差不能为负。');
    return o;
  }

  function reconcile(left, right, options = {}) {
    const o = {
        ...defaults,
        ...options
      },
      rate = percent(o.fee_rate),
      tol = money(o.tolerance || '0', '金额容差');
    const tables = [left, right],
      ids = [keys(left, o.left_key), keys(right, o.right_key)];
    const amounts = [clean(o.left_amount) || clean(o.right_amount), clean(o.right_amount) || clean(o
      .left_amount)];
    const monetary = !!amounts[0];
    if (tol < 0n) fail('金额容差不能为负。');
    if (rate && !monetary) fail('请指定金额列，或将手续费率设为 0。');
    if (!ids[0].length || ids[0].length !== ids[1].length || ids.some(arr => new Set(arr).size !== arr
        .length))
      fail('两边匹配列数量须相同，每边不能有重复列。');
    const map = new Map();
    tables.forEach((t, side) => {
      const cols = ids[side].map(k => column(t, k)),
        amount = monetary ? column(t, amounts[side]) : -1;
      for (const {
          cells,
          no
        }
        of t.rows) {
        const key = cols.map(i => clean(cells[i])),
          packed = JSON.stringify(key);
        if (key.includes('')) fail(t.name + ' 第 ' + no + ' 行的匹配值为空。');
        const value = monetary ? money(cells[amount], t.name + ' 第 ' + no + ' 行「' + amounts[side] +
          '」') : 0n;
        const charge = side === 0 ? fee(value, rate) : 0n;
        let g = map.get(packed);
        if (!g) {
          g = {
            key,
            n: [0, 0],
            sum: [0n, 0n],
            fee: 0n,
            refs: []
          };
          map.set(packed, g);
        }
        g.n[side]++;
        g.sum[side] += value;
        g.fee += charge;
        g.refs.push({
          side,
          no,
          value,
          charge
        });
      }
    });
    const groups = [...map.values()],
      diff = [],
      counts = Object.fromEntries(statuses.map(k => [k, 0]));
    let header = extra(ids[0], '核对结果', '左表笔数', '右表笔数');
    let locate = extra(ids[0], '核对结果', '来源', '文件名', '工作表', '原始行号');
    if (monetary) {
      header = extra(header, '左表金额', '右表金额', '差额（左减右）');
      locate = extra(locate, '原始金额');
    }
    if (rate) {
      header = extra(header, '左表手续费', '左表扣费后', '差额（扣费后减右）');
      locate = extra(locate, '左表手续费', '左表扣费后');
    }
    const all = [header],
      differences = [header],
      trace = [locate];
    let gross = 0n,
      settled = 0n,
      fees = 0n;
    for (const g of groups) {
      const [a, b] = g.n, [l, r] = g.sum;
      gross += l;
      settled += r;
      fees += g.fee;
      g.net = l - g.fee;
      g.delta = g.net - r;
      g.status = !a ? '仅右表' : !b ? '仅左表' : magnitude(g.delta) > tol ? (a === b ? '金额不符' : '金额和笔数不符') : (
        a === b ? '一致' : '笔数不符');
      counts[g.status]++;
      const row = [...g.key, g.status, a, b];
      if (monetary) row.push(l, r, l - r);
      if (rate) row.push(g.fee, g.net, g.delta);
      all.push(row);
      if (g.status !== '一致') {
        diff.push(g);
        differences.push(row);
      }
    }
    if (o.trace) {
      for (const g of [...diff].sort((a, b) => compare(a.key, b.key))) {
        for (const ref of g.refs) {
          const {
            side,
            no,
            value,
            charge
          } = ref, t = tables[side];
          const row = [...g.key, g.status, side ? '右表' : '左表', t.name, t.sheet, no];
          if (monetary) row.push(value);
          if (rate) row.push(...(side ? [null, null] : [charge, value - charge]));
          trace.push(row);
        }
      }
    }
    const overview = [
      ['项目', '结果'],
      ['左表', left.name],
      ['右表', right.name],
      ['左表笔数', left.rows.length],
      ['右表笔数', right.rows.length],
      ['匹配值总组数', groups.length],
      ['一致组数', counts['一致']],
      ['差异组数', diff.length]
    ];
    if (monetary) overview.push(['左表金额合计', gross], ['右表金额合计', settled], ['总差额（左减右）', gross - settled], [
      '允许的金额差', tol
    ]);
    if (rate) overview.push(['左表费率', String(Number(rate) / 1e6) + '%'], ['左表手续费合计', fees], ['左表扣费后合计',
      gross - fees
    ], ['总差额（扣费后减右）', gross - fees - settled]);
    for (const label of statuses.slice(0, -1)) overview.push([label + '组数', counts[label]]);
    const sheets = {
      '差异明细': differences,
      '全部明细': all,
      '对账概览': overview
    };
    if (o.trace) sheets['异常定位'] = trace;
    return {
      groups,
      diff,
      counts,
      gross,
      settled,
      fees,
      delta: gross - fees - settled,
      monetary,
      rate,
      tol,
      sheets
    };
  }

  function compare(a, b) {
    for (let i = 0; i < a.length; i++)
      if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }

  function merge(tables, dedupe, source) {
    const header = [...new Set(tables.flatMap(t => t.header))];
    if (header.length > 256) fail('合并后超出 256 列。');
    if (header.length * tables.reduce((a, t) => a + t.rows.length, 0) > 900000) fail('合并后超出 90 万个单元格。');
    const rows = [source ? extra(header, '来源文件') : header],
      seen = new Set();
    let removed = 0;
    for (const t of tables) {
      const ids = header.map(k => t.header.indexOf(k));
      for (const r of t.rows) {
        const line = ids.map(i => r.cells[i] ?? '');
        if (dedupe) {
          const key = JSON.stringify(line);
          if (seen.has(key)) {
            removed++;
            continue;
          }
          seen.add(key);
        }
        if (source) line.push(t.name);
        rows.push(line);
      }
    }
    return {
      rows,
      removed
    };
  }
  return {
    plain,
    decode,
    money,
    percent,
    fee,
    keys,
    flow,
    table,
    parseCSV,
    csv,
    merge,
    reconcile,
    statuses
  };
})();
if (typeof module !== 'undefined') module.exports = Ledger;
