// 정적 대시보드 렌더러 — window.__DASH__(빌드 시 embed된 분석 데이터)로 차트를 그린다.
// 서버 fetch 없음. 그룹 탭은 리로드 없이 클라이언트에서 전환.
(function () {
  const app = document.getElementById('app');
  const DASH = window.__DASH__ || { groups: [], data: { __all__: null } };

  // ---------- DOM 헬퍼 ----------
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') node.innerHTML = v;
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}, ...children) => {
    const node = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) { if (c) node.appendChild(c); }
    return node;
  };
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IMP_ORDER = ['high', 'mid', 'low'];
  const impLabel = k => ({ high: '상', mid: '중', low: '하' })[k] || '';
  const impBadge = k => el('span', { class: `badge badge-${k}` }, impLabel(k));

  // ---------- 차트 ----------
  function legendImportance() {
    return el('div', { class: 'legend' },
      ...IMP_ORDER.map(k => el('span', { class: 'li' },
        el('span', { class: `swatch sw-${k}` }), impLabel(k))));
  }

  function donutChart(imp) {
    const totalN = imp.high + imp.mid + imp.low || 1;
    const r = 52, cx = 64, cy = 64, C = 2 * Math.PI * r;
    let acc = 0;
    const arcs = IMP_ORDER.filter(k => imp[k] > 0).map(k => {
      const frac = imp[k] / totalN;
      const dash = Math.max(frac * C - 2, 0);
      const circle = svg('circle', {
        cx, cy, r, fill: 'none', 'stroke-width': 20,
        'stroke-dasharray': `${dash} ${C - dash}`,
        'stroke-dashoffset': `${-acc * C}`,
        transform: `rotate(-90 ${cx} ${cy})`,
        style: { stroke: `var(--imp-${k})` },
      });
      circle.appendChild(svg('title', {}, document.createTextNode(`${impLabel(k)} ${imp[k]}건 (${Math.round(frac * 100)}%)`)));
      acc += frac;
      return circle;
    });
    const svgEl = svg('svg', { viewBox: '0 0 128 128', width: 128, height: 128, role: 'img', 'aria-label': `중요도 구성: 상 ${imp.high}, 중 ${imp.mid}, 하 ${imp.low}` },
      ...arcs,
      svg('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', style: { font: '700 22px system-ui', fill: 'var(--text)' } }, document.createTextNode(String(totalN))),
      svg('text', { x: cx, y: cy + 16, 'text-anchor': 'middle', style: { font: '500 11px system-ui', fill: 'var(--muted)' } }, document.createTextNode('총 항목')),
    );
    const legend = el('div', { class: 'donut-legend' },
      ...IMP_ORDER.map(k => el('div', { class: 'li' },
        el('span', { class: `swatch sw-${k}` }),
        el('span', {}, `${impLabel(k)} 중요도`),
        el('span', { class: 'cnt' }, `${imp[k]} · ${Math.round(imp[k] / totalN * 100)}%`),
      )));
    return el('div', { class: 'donut-wrap' }, svgEl, legend);
  }

  function stackedHBars(rows) {
    const maxTotal = Math.max(1, ...rows.map(r => r.total));
    return el('div', {},
      legendImportance(),
      ...rows.map(r => {
        const segs = IMP_ORDER.filter(k => r[k] > 0).map((k, i, arr) => {
          const w = r[k] / maxTotal * 100;
          return el('div', {
            class: `seg seg-${k}${i === 0 ? ' first' : ''}${i === arr.length - 1 ? ' last' : ''}`,
            style: { width: `${w}%` },
            title: `${r.name} · ${impLabel(k)} ${r[k]}건`,
          }, w >= 7 ? String(r[k]) : '');
        });
        return el('div', { class: 'hbar-row' },
          el('div', { class: 'hbar-head' },
            el('span', { class: 'name' }, r.name),
            el('span', { class: 'brk' }, `상 ${r.high} · 중 ${r.mid} · 하 ${r.low} · 합 ${r.total}`),
          ),
          el('div', { class: 'hbar' }, ...segs),
        );
      }));
  }

  function timelineChart(timeline) {
    const max = Math.max(1, ...timeline.map(t => t.total));
    return el('div', {},
      legendImportance(),
      el('div', { class: 'timeline' },
        ...timeline.map(t => {
          const stackH = t.total / max * 100;
          const segs = IMP_ORDER.filter(k => t[k] > 0).map((k, i) =>
            el('div', {
              class: `tl-seg${i === 0 ? ' top' : ''}`,
              style: { height: `${t[k] / t.total * 100}%`, background: `var(--imp-${k})` },
              title: `${t.date} · ${impLabel(k)} ${t[k]}건`,
            }));
          const [, mo, d] = t.date.split('-');
          return el('div', { class: 'tl-col' },
            el('div', { class: 'tl-total' }, String(t.total)),
            el('div', { class: 'tl-stack', style: { height: `${stackH}%` } }, ...segs),
            el('div', { class: 'tl-label' }, `${mo}/${d}`),
          );
        })));
  }

  function heatmap(matrix) {
    const { competitors, keywords, cells } = matrix;
    const max = Math.max(1, ...cells.flat().map(c => c.total));
    const head = el('tr', {}, el('th', { class: 'rowhead' }, ''), ...keywords.map(k => el('th', {}, k)));
    const rows = competitors.map((c, ri) =>
      el('tr', {}, el('th', { class: 'rowhead' }, c),
        ...keywords.map((k, ci) => {
          const cell = cells[ri][ci];
          const pct = cell.total === 0 ? 0 : Math.round(15 + 85 * (cell.total / max));
          const strong = pct > 55;
          return el('td', {
            class: 'heat-cell',
            style: {
              background: cell.total === 0 ? 'var(--bg)' : `color-mix(in srgb, var(--seq) ${pct}%, transparent)`,
              color: cell.total === 0 ? 'var(--muted)' : (strong ? 'var(--seq-ink)' : 'var(--text)'),
            },
            title: `${c} × ${k}: ${cell.total}건 (상 ${cell.high}·중 ${cell.mid}·하 ${cell.low})`,
          }, cell.total ? String(cell.total) : '·');
        })));
    return el('div', {},
      el('div', { class: 'legend' }, el('span', { class: 'li' }, el('span', { class: 'swatch sw-seq' }), '항목 수 (진할수록 많음)')),
      el('div', { class: 'heatmap' }, el('table', { class: 'heat-table' }, el('thead', {}, head), el('tbody', {}, ...rows))));
  }

  function sourceBars(topSources) {
    if (!topSources.length) return el('div', { class: 'empty' }, '출처 데이터 없음');
    const max = Math.max(1, ...topSources.map(s => s.count));
    return el('div', {},
      ...topSources.map(s => el('div', { style: { display: 'grid', gridTemplateColumns: '160px 1fr auto', gap: '8px', alignItems: 'center', margin: '7px 0', fontSize: '0.86rem' } },
        el('span', { class: 'src-name', title: s.host }, s.host, s.portal ? el('span', { class: 'src-portal' }, '포털') : null),
        el('div', { style: { background: 'var(--bg)', borderRadius: '4px', height: '14px' } },
          el('div', { class: 'src-bar', style: { width: `${s.count / max * 100}%` }, title: `${s.host}: ${s.count}건` })),
        el('span', { class: 'src-cnt' }, String(s.count)),
      )));
  }

  function highlightsList(highlights) {
    if (!highlights.length) return el('div', { class: 'empty' }, "'상' 등급 항목이 없습니다.");
    return el('div', { class: 'hl-list' },
      ...highlights.map(h => el('div', { class: 'hl-item' },
        el('span', { class: 'hl-date' }, h.date.slice(5)),
        impBadge('high'),
        el('div', {},
          el('div', { class: 'hl-title' }, h.source ? el('a', { href: h.source, target: '_blank', rel: 'noreferrer noopener' }, h.title) : h.title),
          el('div', { class: 'hl-meta' }, `${h.competitor} · ${h.keyword}${h.host ? ' · ' + h.host : ''}`),
        ))));
  }

  function dataTableView(a) {
    const compTable = el('table', { class: 'data-table' },
      el('thead', {}, el('tr', {}, el('th', {}, '경쟁사'), el('th', {}, '상'), el('th', {}, '중'), el('th', {}, '하'), el('th', {}, '합'))),
      el('tbody', {}, ...a.byCompetitor.map(c =>
        el('tr', {}, el('td', {}, c.name), el('td', {}, String(c.high)), el('td', {}, String(c.mid)), el('td', {}, String(c.low)), el('td', {}, String(c.total))))));
    const tlTable = el('table', { class: 'data-table' },
      el('thead', {}, el('tr', {}, el('th', {}, '날짜'), el('th', {}, '상'), el('th', {}, '중'), el('th', {}, '하'), el('th', {}, '합'))),
      el('tbody', {}, ...a.timeline.map(t =>
        el('tr', {}, el('td', {}, t.date), el('td', {}, String(t.high)), el('td', {}, String(t.mid)), el('td', {}, String(t.low)), el('td', {}, String(t.total))))));
    return el('div', {}, el('h4', { style: { margin: '12px 0 4px' } }, '경쟁사별'), compTable,
      el('h4', { style: { margin: '16px 0 4px' } }, '날짜별'), tlTable);
  }

  // ---------- 렌더 ----------
  let active = new URLSearchParams(location.search).get('group') || '__all__';
  if (active !== '__all__' && !DASH.data[active]) active = '__all__';

  function mkTab(label, count, on, val) {
    return el('button', {
      class: 'group-tab' + (on ? ' on' : ''),
      onclick: () => {
        active = val;
        const qs = val === '__all__' ? '' : '?group=' + encodeURIComponent(val);
        history.replaceState(null, '', location.pathname + qs);
        mount();
      },
    }, label, el('span', { class: 'gt-count' }, String(count)));
  }

  function render() {
    const a = DASH.data[active] || DASH.data['__all__'];
    const totalAll = DASH.groups.reduce((s, g) => s + g.count, 0);
    const groupTabs = el('div', { class: 'group-tabs' },
      mkTab('전체 통합', totalAll, active === '__all__', '__all__'),
      ...DASH.groups.map(g => mkTab(g.name, g.count, active === g.name, g.name)));

    const header = el('div', {},
      el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' } },
        el('h1', { class: 'page-title' }, '분석 대시보드'),
        el('span', { class: 'page-sub', style: { margin: 0 } }, active === '__all__' ? '전체 그룹 통합' : `그룹: ${active}`)),
      el('div', { class: 'group-tabs-label' }, '작업 그룹으로 나눠 보기'),
      groupTabs);

    if (!a || !a.totals.items) {
      return el('div', {}, header, el('div', { class: 'empty' }, '이 그룹에는 분석할 브리핑이 없습니다.'));
    }

    const insightBox = el('div', { class: 'insight-box' },
      el('ul', {}, ...a.insights.map(txt => {
        const li = el('li', {});
        li.innerHTML = escapeHtml(txt).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        return li;
      })));

    const kpi = el('div', { class: 'kpi-row' },
      el('div', { class: 'kpi' }, el('div', { class: 'kpi-value' }, String(a.totals.briefings)), el('div', { class: 'kpi-label' }, '브리핑 수')),
      el('div', { class: 'kpi' }, el('div', { class: 'kpi-value' }, String(a.totals.items)), el('div', { class: 'kpi-label' }, '총 항목')),
      el('div', { class: 'kpi accent' }, el('div', { class: 'kpi-value' }, String(a.totals.high)), el('div', { class: 'kpi-label' }, "'상' 항목")),
      el('div', { class: 'kpi' }, el('div', { class: 'kpi-value' }, String(a.totals.sources)), el('div', { class: 'kpi-label' }, '고유 출처')));

    const tableWrap = el('div', { hidden: true }, dataTableView(a));
    const toggleBtn = el('button', { class: 'toggle-btn', onclick: () => {
      const show = tableWrap.hasAttribute('hidden');
      if (show) tableWrap.removeAttribute('hidden'); else tableWrap.setAttribute('hidden', '');
      toggleBtn.textContent = show ? '표 숨기기' : '표로 보기';
    } }, '표로 보기');

    const panel = (cls, title, sub, body) =>
      el('div', { class: `panel ${cls}` }, el('h3', {}, title), sub ? el('p', { class: 'panel-sub' }, sub) : null, body);

    return el('div', {}, header,
      el('div', { style: { margin: '14px 0 16px' } }, insightBox),
      el('div', { style: { marginBottom: '16px' } }, kpi),
      el('div', { class: 'dash-grid' },
        panel('col-4', '중요도 구성', '전체 항목의 상·중·하 비율', donutChart(a.importance)),
        panel('col-8', '시간 추이', '날짜별 항목 수 (색=중요도)', timelineChart(a.timeline)),
        panel('col-6', '경쟁사별 활동량', '막대 길이=항목 수, 색=중요도', stackedHBars(a.byCompetitor)),
        panel('col-6', '키워드별 활동량', '막대 길이=항목 수, 색=중요도', stackedHBars(a.byKeyword)),
        panel('col-8', '경쟁사 × 키워드 히트맵', '어떤 조합에 이슈가 몰리는지', heatmap(a.matrix)),
        panel('col-4', '최다 인용 출처', 'Top 10 언론·포털', sourceBars(a.topSources)),
        panel('col-12', "정성 하이라이트 · '상' 등급 이슈", '즉시 챙겨봐야 할 움직임', highlightsList(a.highlights)),
        panel('col-12', '원본 데이터 (접근성)', null, el('div', {}, toggleBtn, tableWrap)),
      ));
  }

  function mount() { app.replaceChildren(render()); }
  mount();
})();
