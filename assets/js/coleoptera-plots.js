/* Coleoptera plot tab. The original rows remain the unit of analysis. */
const ColeopteraPlots = (() => {
  'use strict';

  const count = 'Diploid.number';
  const code = 'Sex.chromosome.system';
  const system = 'Sex.Chromosome.System';
  const fields = {
    Suborder: 'Suborder', Family: 'Family', Genus: 'Genus', species: 'Species',
    [code]: 'Sex chromosome code', [system]: 'Sex chromosome group',
    'Reproductive.mode': 'Reproductive mode', 'Ploidy.level': 'Ploidy level',
    'B.chromosomes': 'B chromosomes'
  };
  const diploid = 'Diploid number (2n)';
  const types = {
    histogram: ['Histogram', 'M2 21h28 M4 21V13h6v8m0-8V4h6v17m0-14h6v14m0-10h6v10'],
    box: ['Box', 'M9 2v5m-4 0h8v10H5zM5 12h8m-4 5v5M23 5v5m-4 0h8v9h-8zM19 14h8m-4 5v3'],
    violin: ['Violin', 'M16 2C9 3 16 8 10 11S5 22 16 22S28 14 22 11S23 3 16 2ZM16 7v10M14 14h4'],
    points: ['Points', 'M5 18h1m3-5h1M6 8h1m5-5h1M3 12h1m4 9h1m11-6h1m4-6h1m-8-3h1m4 5h1m3 6h1m-5 4h1'],
    bars: ['Bars', 'M3 3h25v4H3zM3 10h16v4H3zM3 17h21v4H3zM13 3v4m-2 3v4m5 3v4'],
    heatmap: ['Heatmap', 'M3 3h26v18H3zM3 9h26M3 15h26M12 3v18M21 3v18M5 5h5v2H5zM14 11h5v2h-5zM23 17h4v2h-4z']
  };
  const colors = {
    lab: ['#903654','#177c80','#c78a28','#6261a6','#52904c','#bb592e','#507ca7','#985a98','#76624e','#7a8c2e','#c77489','#59626a'],
    contrast: ['#0072b2','#d55e00','#009e73','#cc79a7','#e69f00','#56b4e9','#5b486e','#8b861e','#55353a','#8d939e','#6a9f3c','#cc436a']
  };
  const fmt = n => n.toLocaleString('en-US');
  const name = key => fields[key] || (key === count ? diploid : 'All');
  const value = (row, key) => key ? String(row[key] ?? '').trim() || 'unreported' : 'All';
  const hasCount = r => Number.isFinite(r[count]) && r[count] > 0;
  const escape = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const compare = (a,b) => a.localeCompare(b, 'en', {numeric:true});
  const icon = (path, weight = 1.65) => '<svg viewBox="0 0 32 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="' + weight + '"><path d="' + path + '"/></svg>';

  function stats(rows) {
    const ns = rows.filter(hasCount).map(r => r[count]).sort((a,b) => a-b);
    const n = ns.length;
    if (!n) return {n:0, min:'', median:'', mean:'', max:''};
    const median = (ns[Math.floor((n-1)/2)] + ns[Math.floor(n/2)]) / 2;
    return {n, min:ns[0], median, mean:+(ns.reduce((a,b) => a+b, 0)/n).toFixed(3), max:ns[n-1]};
  }

  function group(rows, getKey) {
    const groups = new Map();
    for (const r of rows) {
      const key = getKey(r);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    return groups;
  }

  function rank(rows, key) {
    return Array.from(group(rows, r => value(r,key)), ([label, rs]) => ({label, n:rs.length}))
      .sort((a,b) => b.n - a.n || compare(a.label,b.label));
  }

  // Select explicit values first, then apply frequency limits. Keep every
  // underlying row so figures, summary statistics and downloads agree.
  function analyze(source, cfg) {
    const {x, series, hist, heat, dist, low, high, clean, known, bin, order} = cfg;
    const needsCount = hist || dist || x === count || series === count || low || high;
    const keys = [x, series].filter(k => k && k !== count);
    const available = source.filter(r =>
      (!needsCount || hasCount(r)) && (!low || r[count] >= low) && (!high || r[count] <= high) &&
      (!clean || !r.Caution) && (!known || keys.every(k => value(r,k) !== 'unreported')));
    const axes = keys.map(key => ({
      key, choices:rank(available,key), ...cfg.selection(key)
    }));
    let rows = available;
    const notes = [];
    if (low || high) notes.push('2n ' + (low || 'min') + '–' + (high || 'max'));
    if (clean) notes.push('Cautions excluded');
    if (known && keys.length) notes.push('Unreported groups hidden');
    for (const axis of axes) {
      if (!axis.picks.size) continue;
      rows = rows.filter(r => axis.picks.has(value(r,axis.key)));
      notes.push(name(axis.key) + ' · ' + axis.picks.size + ' selected');
    }
    for (const axis of axes) {
      if (axis.picks.size) continue;
      const ranked = rank(rows, axis.key);
      const limit = Math.min(axis.limit,axis.cap);
      if (ranked.length <= limit) continue;
      const chosen = new Set(ranked.slice(0,limit).map(v => v.label));
      rows = rows.filter(r => chosen.has(value(r,axis.key)));
      notes.push(name(axis.key) + ' · top ' + limit + ' of ' + fmt(ranked.length) + ' by records');
    }

    if (cfg.minGroup > 1) {
      const groups = group(rows, r => value(r,x));
      rows = rows.filter(r => groups.get(value(r,x)).length >= cfg.minGroup);
      notes.push('At least ' + fmt(cfg.minGroup) + ' records per ' + name(x).toLowerCase());
    }

    const xKey = hist ? r => String(Math.floor(r[count] / bin) * bin) : r => value(r,x);
    const label = a => hist && bin > 1 ? a + '–' + (+a + bin - 1) : a;
    const byX = group(rows,xKey);
    const bySeries = group(rows, r => value(r,series));
    function ordered(groups, key) {
      const labels = [...groups.keys()];
      if (key === count || order === 'name') return labels.sort(compare);
      if (order === 'median' && key === x) {
        const medians = new Map(labels.map(k => [k, stats(groups.get(k)).median || Infinity]));
        return labels.sort((a,b) => medians.get(a) - medians.get(b) || compare(a,b));
      }
      return labels.sort((a,b) => groups.get(b).length - groups.get(a).length || compare(a,b));
    }
    const xs = ordered(byX,x);
    const ys = ordered(bySeries,series);
    const headers = [name(x), ...(series ? [name(series)] : []), 'Records',
      '% within ' + name(x), series ? '% within ' + name(series) : '% of plotted records',
      'With 2n', 'Min 2n', 'Median 2n', 'Mean 2n', 'Max 2n'];
    const summary = [headers];
    const cells = ys.map(y => {
      const groups = group(bySeries.get(y), xKey);
      return xs.map(a => {
        const members = groups.get(a) || [];
        const n = members.length;
        const col = 100*n/byX.get(a).length;
        const row = 100*n/bySeries.get(y).length;
        const title = label(a) + (series ? ' · ' + y : '');
        const st = stats(members);
        if (heat || n) summary.push([label(a), ...(series ? [y] : []), n,
          +col.toFixed(4), +row.toFixed(4), st.n, st.min, st.median, st.mean, st.max]);
        return {title, members, n, row, col};
      });
    });
    return {rows, axes, notes, xs, ys, label, byX, bySeries, cells, summary, total:source.length,
      missing:needsCount ? source.filter(r => !hasCount(r)).length : 0};
  }

  function table(target, data) {
    const [head,...body] = data;
    const tr = (row, tag) => '<tr>' + row.map(s => '<' + tag + '>' + escape(s) + '</' + tag + '>').join('') + '</tr>';
    target.innerHTML = '<table><thead>' + tr(head,'th') + '</thead><tbody>' +
      body.map(r => tr(r,'td')).join('') + '</tbody></table>';
  }

  function save(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = 'coleoptera-' + filename;
    document.body.append(a);
    a.click();
    a.remove();
  }

  function csv(data, filename) {
    const quote = v => '"' + String(v ?? '').replaceAll('"','""') + '"';
    const text = data.map(row => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([text], {type:'text/csv;charset=utf-8'}));
    save(url,filename + '.csv');
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function saveRows(rows, filename) {
    const keys = Object.keys(rows[0]);
    csv([keys,...rows.map(r => keys.map(k => r[k]))],filename);
  }

  function figure(model, cfg, viewport, dark, exporting = false) {
    const {type, hist, heat, dist, x, series, style, palette, flip, counts, mean, bin} = cfg;
    const {xs, ys, label, cells, byX, bySeries} = model;
    const heading = cfg.title || (hist ? 'Distribution of diploid numbers' + (series ? ' by ' + name(series).toLowerCase() : '') :
      heat ? name(x) + ' by ' + name(series).toLowerCase() :
      dist ? 'Diploid number' + (x ? ' by ' + name(x).toLowerCase() : '') :
      series ? name(series) + ' by ' + name(x).toLowerCase() : 'Records by ' + name(x).toLowerCase());
    const ink = dark ? '#eadfd2' : '#403735';
    const grid = dark ? '#3c3330' : '#ebe6e0';
    const paper = dark ? '#171311' : '#ffffff';
    const color = i => {
      if (palette === 'gray') {
        const v = Math.round(55 + 155*i/Math.max(1,ys.length-1));
        return 'rgb(' + [v,v,v].join(',') + ')';
      }
      return colors[palette][i];
    };
    const sizeLabel = (key, groups) => counts ? ' (' + fmt(groups.get(key).length) + ')' : '';
    const width = Math.max(viewport, exporting ? 1100 : 0,
      hist || flip ? 0 : heat ? xs.length*45 + 242 :
        xs.length * (dist ? Math.max(48, ys.length * 13) : 42) + 155);
    const height = Math.max(exporting ? 640 : cfg.wide ? window.innerHeight * .62 : 425,
      heat ? ys.length * 31 + 180 : flip ? xs.length * (dist ? Math.max(type==='violin'?44:29,ys.length*14) :
        style==='group' ? Math.max(30,ys.length*8) : 29) + 125 : 0);
    const traces = [];
    const percent = ['row','col','share'].includes(style);
    const amount = c => style === 'col' ? c.col : percent ? c.row : c.n;
    const countLabel = percent ? 'Records (%)' : 'Records';
    let xTitle = name(x);
    let yTitle = heat ? name(series) : dist ? diploid : countLabel;
    let caption = '';
    const common = {automargin:true, gridcolor:grid, zeroline:false, tickfont:{size:11}, type:'linear'};
    const categories = (keys, groups) => ({
      ...common, type:'category', categoryorder:'array', categoryarray:keys,
      tickmode:'array', tickvals:keys, ticktext:keys.map(k => escape(k) + sizeLabel(k,groups)),
      showgrid:false
    });
    let a = hist ? {...common, showgrid:false, tick0:0, dtick:Math.max(bin,width<500?10:5)} : categories(xs,byX);
    if (hist && (xs.length <= 6 || bin >= 5)) {
      a.tickmode = 'array';
      a.tickvals = xs.map(k => +k + (bin-1)/2);
      a.ticktext = xs.map(label);
      if (xs.length * 42 > width-70) a.tickangle = -55;
    }
    let b = heat ? {...categories(ys,bySeries), autorange:'reversed'} :
      dist ? {...common, rangemode:'normal'} :
      {...common, rangemode:'tozero', ticksuffix:percent ? '%' : '', ...(style==='col'?{range:[0,100]}:{})};
    if (flip) a.autorange = 'reversed';
    if (!flip && !hist && xs.some(v => v.length*(counts?8:6)+40 > (width-130)/xs.length)) a.tickangle = -42;
    const showLegend = !!series && !heat;
    const legend = {orientation:'h', x:0, y:1.025, yanchor:'bottom', font:{size:11},
      itemclick:false, itemdoubleclick:false, traceorder:'normal', tracegroupgap:2};
    const colorName = y => showLegend ? escape(y) + sizeLabel(y,bySeries) : 'Records';
    const tip = c => '<b>' + escape(c.title) + '</b><br>' + fmt(c.n) + ' records' +
      (percent ? ' · ' + amount(c).toFixed(2) + '%' : '');
    const coordinates = (u,v) => flip ? {x:v, y:u} : {x:u, y:v};
    if (heat) {
      const scale = palette === 'gray' ? [[0,'#f5f5f5'],[1,'#202020']] :
        palette === 'contrast' ? [[0,'#fff5ba'],[.3,'#36aaa1'],[1,'#292358']] :
        [[0,'#fff6e9'],[.25,'#f2b593'],[.6,'#bd5462'],[1,'#590728']];
      traces.push({
        type:'heatmap', x:xs, y:ys, z:cells.map(cs => cs.map(amount)), xgap:2, ygap:2,
        zmin:0, zmax:percent ? 100 : Math.max(...cells.flat().map(c => c.n)),
        colorscale:scale, colorbar:{thickness:12, len:.92, ticksuffix:percent?'%':'', title:{text:percent?'%':'n',side:'top'}},
        text:cells.map(cs => cs.map(tip)), hovertemplate:'%{text}<extra></extra>',
        texttemplate:percent ? '%{z:.1f}%' : '%{z}', textfont:{size:11}
      });
      caption = percent ? 'Each displayed ' + (style === 'row' ? 'row' : 'column') + ' totals 100% before rounding.' :
        'Cells show record counts for each combination.';
    } else if (!dist) {
      const sideBySide = hist && (style==='group' || style==='share');
      const barWidth = bin*.92/(sideBySide ? ys.length : 1);
      ys.forEach((y,i) => {
        traces.push({
          type:'bar', name:colorName(y), orientation:flip?'h':'v',
          ...coordinates(hist ? xs.map(k => +k + (bin-1)/2 +
            (sideBySide ? (i-(ys.length-1)/2)*barWidth : 0)) : xs, cells[i].map(amount)),
          ...(hist ? {width:barWidth} : {}),
          marker:{color:color(i)}, text:cells[i].map(tip), textposition:'none',
          hovertemplate:'%{text}<extra></extra>'
        });
      });
      caption = hist ? 'Each bar covers ' + (bin === 1 ? 'one 2n value.' : bin + ' consecutive 2n values.') :
        'Bar lengths represent ' + (percent ? 'shares within each displayed group.' : 'record counts.');
      if (style === 'share') {
        if (!hist) caption = 'Each bar shows a share of all plotted records.';
        else if (series) caption += ' Percentages use the total in each displayed series.';
      }
    } else {
      ys.forEach((y,i) => {
        // Plotly normalizes violins per trace. Separate the groups so a
        // highly concentrated sample cannot flatten the other densities.
        if (type==='violin') {
          let first = true;
          cells[i].forEach((cell,j) => {
            if (!cell.n) return;
            traces.push({
              type, name:colorName(y), orientation:flip?'h':'v',
              ...coordinates(cell.members.map(() => xs[j]),cell.members.map(r => r[count])),
              offsetgroup:String(i), legendgroup:String(i), scalegroup:i+'-'+j,
              showlegend:first && showLegend, line:{width:1.4,color:color(i)},
              marker:{color:color(i),size:4,opacity:.45}, jitter:.4, pointpos:0,
              points:style==='none' ? false : style, spanmode:'hard',
              box:{visible:true}, meanline:{visible:mean}, scalemode:'width'
            });
            first = false;
          });
          return;
        }
        const positions = [], values = [], hover = [];
        cells[i].forEach((cell,j) => cell.members.forEach((r,k) => {
          // Reproducible spacing along the categorical axis only. Never jitter 2n.
          const jitter = ((k * .61803398875 + .5) % 1 - .5) * .84;
          positions.push(type === 'points' ? j + ((i+.5+jitter)/ys.length-.5)*.86 : xs[j]);
          values.push(r[count]);
          if (type === 'points') hover.push('<i>' + escape(r.species) + '</i><br>2n = ' + r[count] +
            ' · ' + escape(value(r,code)) + '<br>' + escape(r.Citation));
        }));
        const base = {name:colorName(y), ...coordinates(positions,values)};
        if (type === 'points') {
          traces.push({...base, type:'scatter', mode:'markers', marker:{color:color(i), size:+style, opacity:.54},
            text:hover, hovertemplate:'%{text}<extra></extra>'});
        } else {
          const points = style === 'none' ? false : style;
          traces.push({...base, type, orientation:flip?'h':'v', line:{width:1.6,color:color(i)},
            marker:{color:color(i),size:4,opacity:.45}, jitter:.4, pointpos:0,
            boxpoints:points, boxmean:mean});
        }
      });
      if (type === 'points') {
        a = {...a, type:'linear', tickvals:xs.map((_,i) => i), autorange:false,
          range:flip ? [xs.length-.5,-.5] : [-.5,xs.length-.5]};
        caption = 'Points are offset within groups. Each point retains its exact 2n.';
      } else {
        caption = type === 'box' ? 'Boxes show quartiles and median. Whiskers extend to observations within 1.5 IQR.' :
          'Violin widths show estimated density within groups. Small or invariant samples may appear as lines.';
      }
    }
    if (flip) [xTitle,yTitle] = [yTitle,xTitle];
    const title = text => ({text:escape(text), font:{size:13}, standoff:12});
    const note = [fmt(model.rows.length) + ' of ' + fmt(model.total) + ' filtered records'];
    if (percent) note.push(style==='col' ? 'percent within ' + name(x).toLowerCase() :
      series ? 'percent within ' + name(series).toLowerCase() : 'percent of plotted records');
    if (model.notes.length) note.push(...model.notes);
    const subtitle = cfg.note ? '<br><span style="font-size:12px">' + escape(note.join('   ·   ')) + '</span>' : '';
    const layout = {
      width, height, paper_bgcolor:paper, plot_bgcolor:paper, hovermode:'closest',
      font:{family:'Arial, sans-serif',size:12,color:ink},
      xaxis:{...(flip?b:a), title:title(cfg.xTitle || xTitle)},
      yaxis:{...(flip?a:b), title:title(cfg.yTitle || yTitle)},
      margin:{l:48,r:18,b:50,t:exporting ? (cfg.note?105:85) : 15,pad:2},
      legend, showlegend:showLegend, bargap:hist ? .05 : .21,
      barmode:style==='group' && !hist ? 'group' : 'stack', boxmode:'group', violinmode:'group',
      ...(exporting ? {title:{text:escape(heading) + subtitle, x:.5, xanchor:'center', yref:'container', yanchor:'top', y:1-20/height, font:{size:19}}} : {})
    };
    return {traces,layout,heading,caption};
  }

  function mount(root) {
    const $ = id => root.querySelector('#'+id);
    const chart = $('plotly-chart');
    const x = $('plot-x'), series = $('plot-color'), style = $('kp-style');
    const panel = $('kp-picker'), picker = root.querySelector('.kp-pickers');
    const options = $('kp-options'), menu = $('kp-download');
    const dataKeys = Object.keys(fields);
    const selections = new Map();
    const stylesByType = new Map();
    const settings = new Map();
    let source = [], type, model, cfg, subset, frame;
    let lastWidth = 0;

    function fill(select, choices, preferred) {
      select.replaceChildren(...Object.entries(choices).map(([v,t]) => new Option(t,v)));
      if (Object.hasOwn(choices,preferred)) select.value = preferred;
    }

    function setSeries(preferred) {
      const heat = type === 'heatmap';
      const choices = heat ? {} : {'':'None'};
      for (const key of dataKeys) if (key !== x.value) choices[key] = name(key);
      fill(series,choices,preferred);
    }

    function setStyles(preferred) {
      const split = !!series.value;
      const styles = {
        histogram:split ? {stack:'Stacked counts',group:'Grouped counts',share:'% within series'} :
          {stack:'Record count',share:'% of records'},
        bars:split ? {stack:'Stacked counts',group:'Grouped counts',col:'% within group'} :
          {stack:'Record count',share:'% of records'},
        heatmap:{count:'Record count',row:'% within row',col:'% within column'},
        points:{3:'Small points',5:'Medium points',8:'Large points'}
      };
      fill(style,styles[type] || {none:'Summary only',outliers:'Show outliers',all:'All points'},preferred);
    }

    function selectType(next) {
      const mode = t => ['points','box','violin'].includes(t) ? 'dist' : t;
      if (type) {
        settings.set(mode(type), {x:x.value, series:series.value, flip:$('kp-flip').checked});
        stylesByType.set(type,style.value);
      }
      type = next;
      const hist = type === 'histogram', heat = type === 'heatmap', dist = mode(type)==='dist';
      const previous = settings.get(mode(type));
      for (const button of root.querySelectorAll('[data-kind]')) {
        button.setAttribute('aria-pressed',String(button.dataset.kind===type));
      }
      $('kp-bin-wrap').hidden = !hist;
      $('kp-sort-wrap').hidden = hist;
      $('kp-mean-wrap').hidden = !['box','violin'].includes(type);
      $('kp-flip-wrap').hidden = heat || hist;
      $('kp-flip').checked = previous?.flip ?? !(hist || heat);
      $('kp-x-label').textContent = heat ? 'Columns' : 'Group by';
      $('kp-color-label').textContent = heat ? 'Rows' : 'Color by';
      x.closest('label').hidden = x.disabled = hist;
      const choices = hist ? {[count]:diploid} : dist ? {'':'All records',...fields} :
        heat ? {...fields,[count]:diploid} : fields;
      fill(x,choices,previous?.x ?? (heat?code:'Family'));
      setSeries(previous?.series ?? (heat?'Family':type==='bars'?system:''));
      const defaults = {heatmap:'row',bars:'col',box:'outliers',points:'5'};
      setStyles(stylesByType.get(type) || defaults[type]);
      clearLabels();
      refresh();
    }

    function clearLabels() {
      for (const id of ['title','x-title','y-title']) $('kp-'+id).value = '';
    }

    function selection(key) {
      const secondary = series.value===key && type!=='heatmap';
      const which = (secondary?'color:':'axis:') + key;
      if (!selections.has(which)) selections.set(which,{
        picks:new Set(), limit:secondary ? 8 : key===code ? 10 : 12, cap:secondary ? 12 : 80
      });
      return selections.get(which);
    }

    function buildPicker() {
      picker.replaceChildren();
      if (panel.hidden) return;
      for (const axis of model.axes) {
        const {key,choices,picks,cap} = axis;
        const title = name(key);
        const box = document.createElement('section');
        const head = document.createElement('div');
        head.className = 'kp-picker-head';
        const heading = document.createElement('span');
        heading.className = 'kp-picker-title';
        heading.textContent = title;
        const limit = document.createElement('select');
        limit.setAttribute('aria-label',title + ' limit');
        for (const n of [5,8,10,12,20,40,60,80].filter(n => n<=cap)) {
          limit.add(new Option('Top ' + n,n));
        }
        if (choices.length && choices.length<=cap) {
          limit.add(new Option('All ' + fmt(choices.length),'all'));
        }
        limit.value = axis.limit===Infinity && choices.length<=cap ? 'all' :
          String(Math.min(axis.limit,cap));
        limit.onchange = () => { selection(key).limit = limit.value==='all' ? Infinity : Number(limit.value); refresh(); };
        const clear = document.createElement('button');
        clear.textContent = 'Clear';
        clear.setAttribute('aria-label','Clear ' + title);
        clear.onclick = () => { picks.clear(); refresh(false); showChoices(); list(); };
        head.append(heading,limit,clear);
        const search = document.createElement('input');
        search.type = 'search';
        search.placeholder = 'Search ' + title.toLowerCase() + '…';
        search.setAttribute('aria-label',search.placeholder);
        const values = document.createElement('div');
        values.className = 'kp-values';
        const chosen = document.createElement('div');
        chosen.className = 'kp-choice';
        function showChoices() {
          clear.disabled = !picks.size;
          limit.disabled = !!picks.size;
          chosen.textContent = picks.size ? [...picks].join(' · ') + (picks.size>=cap?' (limit reached)':'') :
            limit.value==='all' ? 'All available groups' : 'Automatic · up to ' + limit.value + ' groups';
          for (const input of values.querySelectorAll('input')) input.disabled = !input.checked && picks.size >= cap;
        }
        function list() {
          const find = search.value.trim().toLowerCase();
          const nodes = document.createDocumentFragment();
          for (const {label,n} of choices) {
            if (!label.toLowerCase().includes(find)) continue;
            const item = document.createElement('label');
            const check = document.createElement('input');
            check.type = 'checkbox';
            check.value = label;
            check.checked = picks.has(label);
            check.onchange = () => {
              if (check.checked) picks.add(label); else picks.delete(label);
              showChoices();
              refresh(false);
            };
            const number = document.createElement('small');
            number.textContent = fmt(n);
            item.append(check,label,number);
            nodes.append(item);
          }
          values.replaceChildren(nodes);
          if (!values.childElementCount) values.textContent = 'No matches';
          showChoices();
        }
        search.oninput = list;
        list();
        box.append(head,search,values,chosen);
        picker.append(box);
      }
    }

    function inspect(event) {
      const p = event.points?.[0];
      if (!p) return;
      let members, title;
      if (type === 'points') {
        const row = model.cells[p.curveNumber].flatMap(c => c.members)[p.pointNumber];
        if (!row) return;
        members = [row];
        title = row.species;
      } else {
        const cell = cfg.heat ? model.cells[model.ys.indexOf(String(p.y))]?.[model.xs.indexOf(String(p.x))] :
          model.cells[p.curveNumber]?.[p.pointNumber];
        if (!cell?.n) return;
        members = cell.members;
        title = cell.title;
      }
      subset = members;
      $('kp-cohort').textContent = title + ' · ' + fmt(subset.length) +
        (subset.length===1?' record':' records') + (subset.length>100?' (first 100 shown)':'');
      const keys = ['species',count,code,'Meioformula','Citation','Record.ID','Caution'];
      table($('kp-records'),[['Species','2n','Sex chromosome code','Meioformula','Citation','Record ID','Caution'],
        ...subset.slice(0,100).map(r => keys.map(k => r[k]))]);
      $('kp-inspect').hidden = false;
      $('kp-inspect').scrollIntoView({block:'nearest'});
    }

    function message(text) {
      $('kp-status').textContent = text;
      $('kp-status').hidden = !text;
    }

    function empty(text) {
      if (chart.data) Plotly.purge(chart);
      chart.replaceChildren();
      const p = document.createElement('p');
      p.className = 'kp-empty';
      p.textContent = text;
      chart.append(p);
      $('kp-caption').textContent = '';
    }

    function draw() {
      lastWidth = $('kp-scroll').clientWidth;
      if (!lastWidth || !model?.rows.length) return;
      const dark = document.documentElement.dataset.theme === 'dark';
      cfg.wide = root.classList.contains('kp-wide');
      const view = figure(model,cfg,lastWidth,dark);
      $('kp-heading').textContent = view.heading;
      if (!window.Plotly) {
        empty('The plotting library could not load. Reload the page to try again.');
        return;
      }
      const clickable = !cfg.dist || type==='points';
      $('kp-caption').textContent = view.caption +
        (clickable ? ' Click a ' + (cfg.heat?'cell':cfg.dist?'point':'bar') + ' to inspect records.' : '') +
        (cfg.series && !cfg.heat ? ' Color shows ' + name(cfg.series).toLowerCase() + '.' : '') +
        ([cfg.x,cfg.series].includes(code) ? ' Codes preserve case and pairing suffixes.' : '') +
        (view.layout.width>lastWidth?' Scroll sideways for more groups.':'');
      if (!chart.data) chart.replaceChildren();
      Plotly.react(chart,view.traces,view.layout,{
        displaylogo:false, responsive:false, scrollZoom:false,
        modeBarButtonsToRemove:['select2d','lasso2d','toImage']
      });
      chart.removeAllListeners('plotly_click');
      if (clickable) chart.on('plotly_click',inspect);
    }

    function refresh(rebuild = true) {
      const hist = type==='histogram', heat = type==='heatmap';
      const threshold = !hist && !heat && !!x.value;
      $('kp-threshold').hidden = !threshold;
      cfg = {
        type,hist,heat,dist:!hist && !heat && type!=='bars',
        x:x.value, series:series.value, style:style.value, bin:+$('kp-bin').value,
        low:+$('kp-min').value, high:+$('kp-max').value,
        minGroup:threshold ? +$('kp-min-group').value : 0, note:$('kp-note').checked,
        clean:$('kp-clean').checked, known:$('kp-known').checked,
        order:hist?'size':$('kp-sort').value, palette:$('kp-palette').value,
        flip:!hist && !heat && $('kp-flip').checked, mean:$('kp-mean').checked,
        counts:$('kp-counts').checked, title:$('kp-title').value.trim(),
        xTitle:$('kp-x-title').value.trim(), yTitle:$('kp-y-title').value.trim(), selection
      };
      const invalid = !$('kp-min').validity.valid || !$('kp-max').validity.valid ||
        (threshold && !$('kp-min-group').validity.valid) || (cfg.high && cfg.low > cfg.high);
      model = analyze(invalid ? [] : source,cfg);
      const n = model.rows.length;
      $('kp-inspect').hidden = true;
      $('kp-summary').hidden = !n;
      $('kp-groups').hidden = !model.axes.length;
      $('kp-counts-wrap').hidden = hist && !cfg.series;
      $('kp-known').closest('label').hidden = !model.axes.length;
      if (!model.axes.length) toggle(panel,false);
      menu.hidden = !n;
      menu.open = false;
      message('');
      $('kp-n').textContent = fmt(n) + ' of ' + fmt(source.length) + ' filtered records' +
        (model.missing ? ' · ' + fmt(model.missing) + ' missing 2n' : '');
      $('kp-limits').textContent = model.notes.join('   /   ');
      if (rebuild) buildPicker();
      $('kp-stats').replaceChildren();
      if (!n) {
        $('kp-heading').textContent = 'No records to plot';
        empty(invalid ? 'Enter positive whole numbers with minimum 2n at or below maximum 2n.' :
          'Try clearing the group selection, changing the 2n range or widening the sidebar filters.');
        return;
      }
      if ($('kp-summary').open) table($('kp-stats'),model.summary);
      draw();
    }


    async function download(format) {
      menu.open = false;
      if (!model.rows.length) return;
      if (format==='records') return saveRows(model.rows,type+'-records');
      if (format==='summary') return csv(model.summary,type+'-summary');
      const tmp = document.createElement('div');
      tmp.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none';
      document.body.append(tmp);
      try {
        const filename = type + '.' + format;
        const {traces,layout} = figure(model,cfg,1100,false,true);
        message('Preparing figure…');
        await Plotly.newPlot(tmp,traces,layout,{staticPlot:true});
        const scale = format==='png' ? Math.min(3,12000/Math.max(layout.width,layout.height)) : 1;
        save(await Plotly.toImage(tmp,{format,scale,width:layout.width,height:layout.height}),filename);
        message('');
      } catch (error) {
        message('Could not export the figure. Try fewer groups or another format.');
        console.error(error);
      } finally {
        if (tmp.data) Plotly.purge(tmp);
        tmp.remove();
      }
    }

    function toggle(section, open) {
      section.hidden = !open;
      $(section===panel?'kp-groups':'kp-settings').setAttribute('aria-expanded',String(open));
    }

    function wide(on) {
      const button = $('kp-wide');
      root.classList.toggle('kp-wide',on);
      button.title = on ? 'Exit expanded view (Esc)' : 'Expand chart';
      button.setAttribute('aria-label',button.title);
      button.setAttribute('aria-pressed',String(on));
      button.innerHTML = icon(on?'M4 9h8V2m8 0v7h8M4 15h8v7m8 0v-7h8':'M4 9V2h8m8 0h8v7M4 15v7h8m8 0h8v-7',2);
      if (on) root.scrollTop = 0;
    }

    for (const [kind,[title,path]] of Object.entries(types)) {
      const btn = document.createElement('button');
      btn.dataset.kind = kind;
      btn.innerHTML = icon(path,kind==='points'?3:1.65) + title;
      btn.onclick = () => { if (type!==kind) selectType(kind); };
      root.querySelector('.kp-types').append(btn);
    }
    $('kp-wide').onclick = () => wide(!root.classList.contains('kp-wide'));
    $('kp-settings').onclick = () => { toggle(panel,false); toggle(options,options.hidden); };
    $('kp-groups').onclick = () => { toggle(options,false); toggle(panel,panel.hidden); buildPicker(); };
    $('kp-clear').onclick = () => { $('kp-inspect').hidden = true; };
    $('kp-subset').onclick = () => saveRows(subset,type+'-selection');
    $('kp-summary').ontoggle = () => {
      if ($('kp-summary').open) table($('kp-stats'),model.summary);
    };
    menu.querySelectorAll('button').forEach(btn => { btn.onclick = () => download(btn.dataset.format); });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
    document.addEventListener('keydown', e => {
      if (e.key!=='Escape') return;
      if (menu.open) menu.open = false;
      else if (root.classList.contains('kp-wide')) wide(false);
    });
    x.onchange = () => {
      setSeries(series.value);
      setStyles(style.value);
      clearLabels();
      refresh();
    };
    series.onchange = () => { setStyles(style.value); clearLabels(); refresh(); };
    style.onchange = $('kp-bin').onchange = () => refresh();
    options.onchange = e => {
      if (e.target.id==='kp-flip') {
        const a = $('kp-x-title'), b = $('kp-y-title');
        [a.value,b.value] = [b.value,a.value];
      }
      if (e.target.type!=='text') refresh();
    };
    options.oninput = e => {
      if (e.target.type==='text') {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => refresh(false));
      }
    };
    function reset() {
      for (const input of options.querySelectorAll('input')) {
        if (input.type==='checkbox') input.checked = input.defaultChecked;
        else input.value = '';
      }
      for (const select of options.querySelectorAll('select')) select.selectedIndex = 0;
      $('kp-bin').value = '1';
      toggle(panel,false);
      toggle(options,false);
      settings.clear();
      stylesByType.clear();
      selections.clear();
      type = null;
      selectType('histogram');
    }
    $('kp-reset').onclick = reset;
    wide(false);
    reset();
    new ResizeObserver(() => {
      if ($('kp-scroll').clientWidth !== lastWidth) draw();
    }).observe($('kp-scroll'));
    new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    return {update(rows) {
      source = rows;
      if (root.clientWidth) refresh();
    }};
  }

  return {mount};
})();
