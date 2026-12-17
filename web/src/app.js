(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));
  const icon = id => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';
  const dialog = document.querySelector('dialog');
  let timer;

  function notify(msg, isError = false) {
    clearTimeout(timer);
    $('error').hidden = $('notice').hidden = true;
    const el = $(isError ? 'error' : 'notice');
    el.hidden = false;
    el.textContent = msg;
    timer = setTimeout(() => {
      el.hidden = true;
    }, isError ? 8500 : 2700);
  }
  $('error').onclick = () => {
    $('error').hidden = true;
  };

  function guard(fn) {
    return async (...args) => {
      try {
        $('error').hidden = true;
        await fn(...args);
      } catch (e) {
        notify(e.message || '无法完成操作，请检查文件。', true);
      }
    };
  }

  function on(id, fn) {
    $(id).onclick = guard(fn);
  }

  function modal(title, html) {
    $('dTitle').textContent = title;
    $('dBody').innerHTML = html;
    dialog.showModal();
  }
  on('close', () => dialog.close());
  dialog.onclick = e => {
    if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) dialog.close();
  };
  on('privacy', () => modal('文件只在本机处理',
    '<p>表格和图片由当前浏览器直接读取。此页面没有上传接口、分析脚本或云端存储，不会自动保存工作记录。</p><p>刷新或关闭页面即可清除当前工作。导出的文件仍会留在你的下载目录。共用设备上请妥善处理下载记录。</p>'
    ));
  on('help', () => modal('对账口径',
    '<p><b>按组核对</b>　选定匹配列，相同值合并汇总。多个店铺共用订单号时，可添加店铺列。匹配时去除首尾空格、区分大小写，保留 CSV 编号前导零。</p><p><b>手续费与退款</b>　按左表每笔金额乘以费率，四舍五入到分，再汇总。退款请填负数，按相同比例退费。已扣费的数据请设为 0%。</p><p><b>差额与容差</b>　左表原额减手续费，再减右表到账。正数表示少到，负数表示多到。容差包含边界，笔数单独检查。两边都选「只核笔数」可跳过金额。</p><p>两表应使用相同币种和账期。不做汇率换算，金额小于一分的非零尾数会报错。Excel 使用缓存值，日期可能显示为数字。CSV 行号按逻辑记录计算，表头和空行计入编号。</p>'
    ));
  $('offline').href = location.href.split('#')[0];
  on('desktop', () => modal('Linux 桌面版',
    '<p>方寸 2.0.0 支持 x86_64 Linux。可从发行包取得 Fangcun-2.0.0-customer.zip，解压后为 AppImage 添加执行权限并打开。</p><p>在网页版选好列和费率后导出流程 JSON，桌面版导入该流程，按左、右顺序重新选择文件。流程只保存列名与参数，不包含账单数据。TSV 请先另存为 CSV。</p>' +
    (desktopURL ? '<a href="' + esc(desktopURL) + '" download>下载 Linux 客户包</a>' : '')));
  const menus = [...document.querySelectorAll('nav button')];
  for (const btn of menus) btn.onclick = () => {
    menus.forEach(b => {
      $(b.dataset.view).hidden = b !== btn;
      b.setAttribute('aria-pressed', b === btn);
    });
    document.title = '方寸办公 · ' + btn.textContent.trim();
    $('error').hidden = true;
    window.scrollTo(0, 0);
  };

  function save(name, content, type = 'text/plain;charset=utf-8') {
    const href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], {
      type
    }));
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }
  const csv = (name, rows) => save(name + '.csv', Ledger.csv(rows), 'text/csv;charset=utf-8');
  const xlsx = (name, sheets) => save(name + '.xlsx', Workbook.write(sheets));

  function drop(target, input, read) {
    const handle = guard(async files => {
      if (files.length) await read([...files]);
    });
    input.onchange = () => {
      handle(input.files);
      input.value = '';
    };
    target.onclick = () => input.click();
    target.ondragover = e => {
      e.preventDefault();
      target.classList.add('active');
    };
    target.ondragleave = () => target.classList.remove('active');
    target.ondrop = e => {
      e.preventDefault();
      target.classList.remove('active');
      handle(e.dataTransfer.files);
    };
  }
  const art = side =>
    '<svg class="art" aria-hidden="true" viewBox="0 0 94 70"><defs><linearGradient id="card' + side +
    '" x2=".6" y2="1"><stop stop-color="' + (side ? '#5bd0b1' : '#a298ff') +
    '"/><stop offset="1" stop-color="' + (side ? '#11a783' : '#6854e8') +
    '"/></linearGradient></defs><ellipse cx="47" cy="63" rx="34" ry="4" fill="' + (side ? '#dcefeb' :
      '#e7e4fc') +
    '"/><g transform="rotate(-10 44 36)"><rect x="23" y="9" width="43" height="50" rx="5" fill="' + (side ?
      '#a6e7d8' : '#c6bfff') +
    '"/></g><rect x="28" y="6" width="44" height="54" rx="6" fill="white" stroke="' + (side ? '#bae4dd' :
      '#d7d2fd') + '"/><path stroke="' + (side ? '#a3dbcd' : '#c1baf7') +
    '" stroke-width="3" stroke-linecap="round" d="M37 16h17m-17 8h26M37 32h26M37 40h26m-14 8h14"/><rect x="15" y="28" width="32" height="29" rx="6" fill="url(#card' +
    side +
    ')"/><path d="M31 50V35m-6 6 6-6 6 6" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const names = ['left', 'right'],
    sideNames = ['左表', '右表'];
  let books = [null, null],
    tables = [null, null],
    selected = [
      [],
      []
    ],
    amounts = ['', ''],
    config = null,
    report, page = 0;
  let keyCount = 1,
    version = 0,
    busy = false;

  function guess(t, re) {
    return t.header.find(k => re.test(k)) || '';
  }

  function selectDefault(side) {
    const t = tables[side];
    if (!t) return;
    const k = names[side];
    selected[side] = config ? Ledger.keys(t, config[k + '_key']) : [guess(t,
      /订单号|商户单号|流水号|交易单号|单据号|order.?id/i) || t.header[0]];
    amounts[side] = config ? (config[k + '_amount'] || config[side ? 'left_amount' : 'right_amount'])
    .trim() : guess(t, /金额|实收|应收|到账|amount|price/i);
  }

  function selectHTML(id, label, choices, current, placeholder = '', disabled = false) {
    const missing = current && !choices.includes(current);
    const options = [...(placeholder ? [''] : []), ...choices];
    return '<label>' + label + '<select id="' + id + '" ' + (disabled ? 'disabled' : '') + '>' +
      (missing ? '<option selected value="' + esc(current) + '">缺少 ' + esc(current) + '</option>' : '') +
      options.map(v => '<option value="' + esc(v) + '" ' + (v === current ? 'selected' : '') + '>' + esc(
        v || placeholder) + '</option>').join('') + '</select></label>';
  }

  function ready() {
    const complete = tables.every(Boolean) && !busy;
    $('run').disabled = $('exportFlow').disabled = !complete;
    $('moreKey').disabled = !complete || keyCount >= Math.min(...tables.map(t => t?.header.length || 0));
    $('swap').disabled = busy || !tables.some(Boolean);
    $('reset').hidden = !(config || tables.some(Boolean));
    $('accept').hidden = !$('reset').hidden;
    $('columnsHelp').textContent = complete ? '多列按上下顺序配对' : '选择文件后可调整列名';
    $('flowStatus').hidden = !config;
  }

  function renderSlot(side) {
    const k = names[side],
      t = tables[side],
      book = books[side],
      slot = $(k + 'Slot');
    const head = '<div class="side"><span><b>' + sideNames[side] + '</b>' + (side ? '到账明细' : '订单明细') +
      '</span></div><input type="file" id="' + k + 'File" accept=".csv,.tsv,.xlsx" hidden>';
    let box = '<button class="drop" id="' + k + 'Pick">' + art(side) +
      '<span class="prompt"><strong>选择文件</strong> 或拖入此处</span><span class="small">单个文件不超过 15 MB</span></button>';
    let labels = '';
    if (t) {
      const preview = [t.header, ...t.rows.slice(0, 2).map(r => r.cells)].map((row, j) => '<tr>' + row
        .slice(0, 3).map(v => j ? '<td>' + esc(v) + '</td>' : '<th>' + esc(v) + '</th>').join('') +
        '</tr>').join('');
      box = '<div class="ready"><div class="filename">' + icon('table') + '<b title="' + esc(t.name) +
        '">' + esc(t.name) + '</b><button class="link" id="' + k +
        'Pick">更换</button></div><p class="small">' + t.rows.length + ' 条数据 · ' + t.header.length +
        ' 列</p><table>' + preview + '</table></div>';
      if (book.names.length) box += selectHTML(k + 'Sheet', '工作表', book.names, t.sheet);
    }
    const h = t?.header || [];
    labels = '<div class="labels">' + selectHTML(k + 'Key0', '匹配列', h, selected[side][0], t ? '' : '请选择', !
      t) + selectHTML(k + 'Amount', '金额列', h, amounts[side], t ? '只核笔数' : '请选择', !t) + '</div>';
    for (let j = 1; j < keyCount; j++) {
      labels += '<div class="moreRow">' + selectHTML(k + 'Key' + j, '匹配列 ' + (j + 1), h, selected[side][
        j] || '', '请选择', !t) + (side ? '<button data-key="' + j + '" aria-label="删除第 ' + (j + 1) +
        ' 个匹配列">' + icon('close') + '</button>' : '') + '</div>';
    }
    slot.innerHTML = head + box + labels;
    drop($(k + 'Pick'), $(k + 'File'), files => load(files, side));
    for (let j = 0; j < keyCount; j++) $(k + 'Key' + j).onchange = e => {
      selected[side][j] = e.target.value;
    };
    $(k + 'Amount').onchange = e => {
      amounts[side] = e.target.value;
    };
    for (const btn of slot.querySelectorAll('[data-key]')) btn.onclick = () => {
      selected.forEach(a => a.splice(+btn.dataset.key, 1));
      keyCount--;
      render();
    };
    if ($(k + 'Sheet')) $(k + 'Sheet').onchange = guard(async e => {
      const id = ++version;
      busy = true;
      ready();
      try {
        const next = await book.read(e.target.value);
        if (id === version) {
          tables[side] = next;
          selectDefault(side);
        }
      } finally {
        if (id === version) {
          busy = false;
          render();
        }
      }
    });
  }

  function render() {
    renderSlot(0);
    renderSlot(1);
    ready();
  }

  function selectedSheet(side, o = config) {
    return (side ? (o?.right_sheet || o?.sheet) : o?.sheet)?.trim() || undefined;
  }
  async function load(files, side) {
    if (files.length > 2) throw new Error('请一次选择一张或两张表。');
    if (busy) throw new Error('请等待当前表格读取完成。');
    const id = ++version;
    busy = true;
    ready();
    $('columnsHelp').textContent = '正在读取表格…';
    try {
      const incoming = await Promise.all(files.map(async (file, i) => {
        const idx = files.length === 2 ? i : side;
        const book = await Workbook.open(file),
          t = await book.read(selectedSheet(idx));
        return {
          idx,
          book,
          t
        };
      }));
      if (id !== version) return;
      for (const {
          idx,
          book,
          t
        }
        of incoming) {
        books[idx] = book;
        tables[idx] = t;
        selectDefault(idx);
      }
      keyCount = Math.max(keyCount, ...selected.map(a => a.length));
    } finally {
      if (id === version) {
        busy = false;
        render();
      }
    }
  }

  function setRules(o) {
    $('rate').value = o.fee_rate.replace(/[％%]$/, '') || '0';
    $('tol').value = o.tolerance || '0.00';
    $('trace').checked = o.trace;
  }

  function reset() {
    version++;
    busy = false;
    books = [null, null];
    tables = [null, null];
    selected = [
      [],
      []
    ];
    amounts = ['', ''];
    keyCount = 1;
    config = null;
    report = null;
    setRules({
      fee_rate: '0',
      tolerance: '0.00',
      trace: true
    });
    render();
  }
  on('reset', reset);
  on('swap', () => {
    [books, tables, selected, amounts].forEach(a => a.reverse());
    config = null;
    render();
  });
  on('moreKey', () => {
    keyCount++;
    render();
  });
  on('demo', () => {
    reset();
    samples.forEach((text, i) => {
      const name = i ? '结算.csv' : '订单.csv';
      tables[i] = Ledger.parseCSV(text, name);
      books[i] = {
        name,
        names: [],
        read: async () => tables[i]
      };
      selectDefault(i);
    });
    render();
    notify('练习表已载入，点击「开始对账」查看差异。');
    if (innerWidth <= 890) $('run').scrollIntoView({
      block: 'center'
    });
  });
  on('importFlow', () => $('flow').click());
  $('flow').onchange = guard(async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 128000) throw new Error('工作流 JSON 过大。');
    let raw;
    try {
      raw = JSON.parse((await f.text()).replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('无法识别工作流 JSON。');
    }
    if (busy) throw new Error('请等待表格读取完成。');
    const o = Ledger.flow(raw),
      id = ++version;
    const next = await Promise.all(books.map((book, i) => book ? book.read(selectedSheet(i, o)) :
      null));
    if (id !== version) return;
    tables = next;
    config = o;
    setRules(o);
    for (const i of [0, 1]) selectDefault(i);
    keyCount = Math.max(1, ...selected.map(a => a.length));
    $('flowStatus').textContent = '已导入流程 · ' + f.name + '　请核实列名与费率。';
    busy = false;
    render();
  });

  function options() {
    if (!tables.every(Boolean)) throw new Error('请先选择两份账单。');
    for (const i of [0, 1]) {
      if (selected[i].length !== keyCount || new Set(selected[i]).size !== keyCount || selected[i].some(k =>
          !tables[i].header.includes(k))) throw new Error(sideNames[i] + '匹配列无效，请检查是否重复或为空。');
      if (amounts[i] && !tables[i].header.includes(amounts[i])) throw new Error(sideNames[i] + '金额列不存在。');
    }
    if (!!amounts[0] !== !!amounts[1]) throw new Error('请为两边都指定金额列，或两边都选择「只核笔数」。');
    const o = {
      left_key: selected[0],
      right_key: selected[1],
      left_amount: amounts[0],
      right_amount: amounts[1],
      fee_rate: $('rate').value.trim() || '0',
      tolerance: $('tol').value.trim() || '0',
      trace: $('trace').checked,
      sheet: books[0].names.length ? tables[0].sheet : '',
      right_sheet: books[1].names.length ? tables[1].sheet : ''
    };
    if (Ledger.percent(o.fee_rate) && !amounts[0]) throw new Error('请指定金额列，或将费率设为 0。');
    if (Ledger.money(o.tolerance, '金额容差') < 0n) throw new Error('金额容差不能为负。');
    return o;
  }
  on('exportFlow', () => {
    const o = options();
    for (const i of [0, 1]) {
      const k = names[i] + '_key',
        v = o[k].join(',');
      if (JSON.stringify(Ledger.keys(tables[i], v)) !== JSON.stringify(o[k])) throw new Error(
        '匹配列中的逗号可能造成歧义，请先调整列名。');
      o[k] = v;
    }
    save('fangcun-reconcile.json', JSON.stringify({
      name: '两表对账',
      steps: [{
        id: 'sheet_reconcile',
        options: o
      }]
    }, null, 2), 'application/json');
  });
  const fmt = n => Ledger.plain(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const count = n => Number(n).toLocaleString('en-US');

  function showReport() {
    const r = report;
    $('setup').hidden = true;
    $('result').hidden = false;
    $('notice').hidden = true;
    $('sources').textContent = tables.map(t => t.name + ' · ' + count(t.rows.length) + ' 笔').join('　/　');
    const figures = [
      ['匹配值总组数', count(r.groups.length), ''],
      ['一致', count(r.counts['一致']), 'green'],
      ['需复核', count(r.diff.length), r.diff.length ? 'danger' : '']
    ];
    if (r.monetary) figures.push(['扣费后差额（元）', fmt(r.delta), '']);
    else figures.push(['核对方式', '仅笔数', '']);
    $('metrics').innerHTML = figures.map(([k, v, c]) => '<div><span class="small">' + k +
        '</span><b class="' + c + '">' + v + '</b></div>').join('') +
      (r.monetary ? '<p><span>左表原额 ' + fmt(r.gross) + '</span><span>手续费 ' + fmt(r.fees) +
        '</span><span>扣费后应收 ' + fmt(r.gross - r.fees) + '</span><span>右表到账 ' + fmt(r.settled) +
        '</span><span>容差 ' + fmt(r.tol) + ' 元</span></p>' : '');
    $('filter').innerHTML = '<option value="diff">全部差异 · ' + count(r.diff.length) +
      '</option><option value="all">全部订单 · ' + count(r.groups.length) + '</option>' + Ledger.statuses.map(
        k => '<option value="' + k + '">' + k + ' · ' + count(r.counts[k]) + '</option>').join('');
    $('filter').value = r.diff.length ? 'diff' : 'all';
    $('query').value = '';
    $('traceCSV').hidden = !r.sheets['异常定位'];
    page = 0;
    list();
    window.scrollTo(0, 0);
  }

  function list() {
    const filter = $('filter').value,
      q = $('query').value.trim().toLowerCase();
    const rows = report.groups.filter(g => (filter === 'all' || (filter === 'diff' ? g.status !== '一致' : g
      .status === filter)) && g.key.some(k => k.toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(rows.length / 30)),
      visible = rows.slice(page * 30, page * 30 + 30);
    const h = ['匹配值', '核对结果', '左 / 右笔数', ...(report.monetary ? ['左表原额', '手续费', '右表到账', '扣费后差额'] : []),
      '原始记录'
    ];
    $('details').innerHTML = '<thead><tr>' + h.map(s => '<th>' + s + '</th>').join('') +
      '</tr></thead><tbody>' +
      (visible.map((g, i) => '<tr><td>' + g.key.map(esc).join(' / ') + '</td><td><span class="badge ' + (g
            .status === '一致' ? 'ok' : '') + '">' + g.status + '</span></td><td>' + g.n.join(' / ') +
          '</td>' +
          (report.monetary ? '<td>' + fmt(g.sum[0]) + '</td><td>' + fmt(g.fee) + '</td><td>' + fmt(g.sum[
            1]) + '</td><td class="' + (g.delta ? 'danger' : '') + '">' + fmt(g.delta) + '</td>' : '') +
          '<td><button data-index="' + i + '" class="link">查看 ' + g.refs.length + ' 笔</button></td></tr>')
        .join('') || '<tr><td colspan="' + h.length + '">没有符合条件的记录</td></tr>') + '</tbody>';
    $('details').onclick = e => {
      const b = e.target.closest('button');
      if (b) showRefs(visible[+b.dataset.index]);
    };
    $('totalRows').textContent = '共 ' + count(rows.length) + ' 组';
    $('page').textContent = (page + 1) + ' / ' + pages;
    $('prev').disabled = page === 0;
    $('next').disabled = page >= pages - 1;
  }

  function showRefs(g) {
    const head = '<p>' + g.status + '　' + (report.monetary ? '扣费后差额 ' + fmt(g.delta) + ' 元' : '') + '</p>';
    modal(g.key.join(' / '), head + '<div class="scroll"><table><tr><th>来源与原始行号</th>' + (report.monetary ?
        '<th>原额</th><th>手续费</th><th>净额</th>' : '') + '</tr>' +
      g.refs.slice(0, 500).map(x => '<tr><td>' + sideNames[x.side] + ' · 第 ' + x.no + ' 行</td>' + (report
        .monetary ? '<td>' + fmt(x.value) + '</td><td>' + (x.side ? '—' : fmt(x.charge)) + '</td><td>' +
        fmt(x.value - x.charge) + '</td>' : '') + '</tr>').join('') +
      '</table></div><p class="small">行号包含表头。' + (g.refs.length > 500 ? '此处仅预览前 500 条记录。' : '') + '</p>');
  }
  on('run', () => {
    report = Ledger.reconcile(...tables, options());
    showReport();
  });
  on('back', () => {
    $('result').hidden = true;
    $('setup').hidden = false;
    report = null;
    window.scrollTo(0, 0);
  });
  on('diffCSV', () => csv('差异明细', report.sheets['差异明细']));
  on('traceCSV', () => csv('异常定位', report.sheets['异常定位']));
  on('book', () => xlsx('两表对账', report.sheets));
  $('filter').onchange = $('query').oninput = () => {
    page = 0;
    list();
  };
  on('prev', () => {
    page--;
    list();
  });
  on('next', () => {
    page++;
    list();
  });
  render();
  let inputs = [],
    merged = null;
  const mergeLabel = $('mergeDrop').innerHTML;
  drop($('mergeDrop'), $('mergeFiles'), files => {
    if (files.length > 20 || files.reduce((s, f) => s + f.size, 0) > 30000000) throw new Error(
      '每次最多 20 个文件，总计 30 MB。');
    inputs = files;
    $('merged').hidden = true;
    $('mergeDrop').textContent = '已选 ' + files.length + ' 份文件 · ' + files.map(f => f.name).join('、') +
      '（点击更换）';
  });
  on('mergeClear', () => {
    inputs = [];
    merged = null;
    $('mergeDrop').innerHTML = mergeLabel;
    $('merged').hidden = true;
  });
  $('source').onchange = $('distinct').onchange = () => {
    $('merged').hidden = true;
  };
  on('mergeGo', async () => {
    if (!inputs.length) throw new Error('请先选择需要整理的表格。');
    const local = inputs,
      all = [];
    let cells = 0;
    for (const file of local) {
      const t = await (await Workbook.open(file)).read();
      cells += t.header.length * t.rows.length;
      if (cells > 900000) throw new Error('表格数据超过 90 万个单元格，请分批处理。');
      all.push(t);
    }
    if (local !== inputs) return;
    merged = Ledger.merge(all, $('distinct').checked, $('source').checked);
    $('merged').querySelector('p').textContent = '已整理 ' + (merged.rows.length - 1) + ' 条数据，删除 ' +
      merged.removed + ' 条重复记录。';
    $('merged').hidden = false;
  });
  on('mergeCSV', () => csv('整理结果', merged.rows));
  on('mergeBook', () => xlsx('整理结果', {
    '合并结果': merged.rows
  }));

  function cleanText() {
    let lines = $('raw').value ? $('raw').value.split('\n') : [];
    const before = lines.length;
    if ($('trim').checked) lines = lines.map(s => s.trim());
    if ($('blank').checked) lines = lines.filter(s => s.trim());
    if ($('unique').checked) lines = Array.from(new Set(lines));
    if ($('sort').checked) lines.sort(new Intl.Collator('zh-CN', {
      numeric: true
    }).compare);
    $('clean').value = lines.join('\n');
    $('textStats').textContent = before + ' 行 → ' + lines.length + ' 行';
    $('txtDown').disabled = $('txtCopy').disabled = !lines.length;
  }
  $('text').oninput = cleanText;
  cleanText();
  on('textSample', () => {
    $('raw').value = '  青柠书店 \n白鹭工坊\n\n青柠书店\n  拾光咖啡\n白鹭工坊';
    cleanText();
  });
  on('txtClear', () => {
    $('raw').value = '';
    cleanText();
  });
  on('txtDown', () => save('清洗结果.txt', $('clean').value));
  on('txtCopy', async () => {
    try {
      await navigator.clipboard.writeText($('clean').value);
      notify('已复制清洗结果。');
    } catch {
      $('clean').select();
      notify('内容已选中，请使用系统复制快捷键。');
    }
  });
  let picture, output, imageVersion = 0;
  const photoLabel = $('photoDrop').innerHTML;

  function clearPic() {
    imageVersion++;
    picture = null;
    output = null;
    for (const id of ['before', 'after']) {
      URL.revokeObjectURL($(id).src);
      $(id).removeAttribute('src');
    }
    $('pictures').hidden = true;
    $('picSave').disabled = true;
    $('photoDrop').innerHTML = photoLabel;
  }
  const KB = n => (n / 1024).toFixed(1) + ' KB';
  async function resize() {
    if (!picture) throw new Error('请先选择图片。');
    const id = ++imageVersion;
    const limit = +$('limit').value,
      quality = +$('quality').value;
    if (!Number.isInteger(limit) || limit < 32 || limit > 6000 || quality < 1 || quality > 100)
    throw new Error('最长边须为 32 到 6000 的整数，质量在 1 到 100 之间。');
    const w = picture.naturalWidth,
      h = picture.naturalHeight,
      scale = Math.min(1, limit / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const g = c.getContext('2d'),
      fmt = $('format').value;
    if (fmt === 'jpeg') {
      g.fillStyle = 'white';
      g.fillRect(0, 0, c.width, c.height);
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, 0, 0, c.width, c.height);
    const blob = await new Promise(resolve => c.toBlob(resolve, 'image/' + fmt, quality / 100));
    if (id !== imageVersion) return;
    if (blob?.type !== 'image/' + fmt) throw new Error('浏览器不支持该输出格式，请选择 JPEG 或 PNG。');
    output = blob;
    URL.revokeObjectURL($('after').src);
    $('after').src = URL.createObjectURL(blob);
    $('compressed').textContent = '输出 ' + c.width + ' × ' + c.height + ' · ' + KB(blob.size);
    $('pictures').hidden = false;
    $('picSave').disabled = false;
  }
  drop($('photoDrop'), $('photo'), async files => {
    const f = files[0];
    if (files.length !== 1 || !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size >
      15000000) throw new Error('请放入一张 15 MB 以内的 JPG、PNG 或 WebP 图片。');
    clearPic();
    const id = imageVersion,
      img = new Image();
    img.src = URL.createObjectURL(f);
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(img.src);
      throw new Error('浏览器无法读取图片。');
    }
    if (id !== imageVersion) {
      URL.revokeObjectURL(img.src);
      return;
    }
    if (img.naturalWidth * img.naturalHeight > 24000000) {
      URL.revokeObjectURL(img.src);
      throw new Error('图片超过 2400 万像素。');
    }
    picture = img;
    $('before').src = img.src;
    $('original').textContent = '原图 ' + img.naturalWidth + ' × ' + img.naturalHeight + ' · ' + KB(f
      .size);
    $('photoDrop').textContent = f.name + '（点击更换）';
    await resize();
  });
  $('image').oninput = e => {
    if (e.target.id !== 'photo') {
      if (picture) imageVersion++;
      $('picSave').disabled = true;
      $('quality').disabled = $('format').value === 'png';
    }
  };
  on('resize', resize);
  on('picClear', clearPic);
  on('picSave', () => save('处理结果.' + (output.type === 'image/jpeg' ? 'jpg' : output.type.split('/')[1]),
    output));
})();
