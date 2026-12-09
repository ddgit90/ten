/* 点々 — つづける（押した日だけ数える） */
(() => {
'use strict';
const { h } = T;
const HC = ['#D4523A', '#E8894A', '#D99A0B', '#2E8463', '#3D8FB5', '#2B4C9B', '#7A5FC0', '#C76A93', '#5A6478'];
const H = () => T.S.habits;

function stats(hb) {
  const ds = Object.keys(hb.log).sort(), t = T.today();
  let best = 0, run = 0, prev = null, back = 0;
  for (const d of ds) {
    const gap = prev ? T.diffDays(prev, d) : 0;
    if (prev && gap === 1) run++;
    else { if (prev && gap >= 3) back++; run = 1; }
    if (run > best) best = run;
    prev = d;
  }
  let cur = 0, c = hb.log[t] ? t : T.addDays(t, -1);
  while (hb.log[c]) { cur++; c = T.addDays(c, -1); }
  const mon = T.addDays(t, -((T.parse(t).getDay() + 6) % 7));
  let wk = 0;
  for (let i = 0; i < 7; i++) if (hb.log[T.addDays(mon, i)]) wk++;
  return { total: ds.length, best, cur, back, wk, mon };
}
function toggle(hb, d) {
  if (hb.log[d]) delete hb.log[d]; else hb.log[d] = 1;
  T.save();
}

/* ---------- その日のメモ ---------- */
const notes = hb => hb.notes || (hb.notes = {});
const noteOf = (hb, d) => (hb.log[d] && hb.notes && hb.notes[d]) || '';
/* 押した日でメモのある日を新しい順に */
const noted = hb => Object.keys(hb.notes || {}).filter(d => hb.log[d] && hb.notes[d].trim()).sort().reverse();
/* よく書く内容をすぐ入れられるように、「、」で区切った単位で新しい順に */
function recentBits(hb, n = 6) {
  const out = [];
  for (const d of noted(hb)) {
    for (const b of hb.notes[d].split(/[、,，\n]/)) {
      const x = b.trim();
      if (x && !out.includes(x)) out.push(x);
      if (out.length >= n) return out;
    }
  }
  return out;
}
/* メモ欄。text が空でなくなったら onFill（その日を押す）を呼ぶ */
function memoBox(hb, d, { onFill, onChange, onCommit } = {}) {
  const input = h('input', { type: 'text', value: notes(hb)[d] || '', enterKeyHint: 'done',
    placeholder: recentBits(hb, 1)[0] ? `前回：${recentBits(hb, 1)[0]}` : '今日の内容をひとこと',
    'aria-label': `${hb.name} ${T.fmt(d, 'mdw')}のメモ` });
  const set = v => {
    const n = notes(hb);
    if (v.trim()) n[d] = v; else delete n[d];
    if (v.trim() && !hb.log[d]) { hb.log[d] = 1; if (onFill) onFill(); }
    T.save();
    if (onChange) onChange();
  };
  input.addEventListener('input', () => set(input.value));
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
  if (onCommit) input.addEventListener('change', onCommit);
  const chips = h('.memo-chips');
  recentBits(hb).forEach(b => chips.append(h('button', { type: 'button', onclick: () => {
    const cur = input.value.trim();
    if (cur.split(/[、,，]/).map(x => x.trim()).includes(b)) return;
    input.value = cur ? `${cur}、${b}` : b;
    set(input.value);
  } }, b)));
  return h('.memo-box', input, chips.children.length ? chips : null);
}

/* 今日のハンコ（ホームでも使う） */
function stamp(hb, big) {
  const t = T.today(), on = !!hb.log[t];
  return h('button.stamp' + (on ? '.on' : '') + (big ? '.big' : ''), {
    type: 'button', 'data-stamp': hb.id, style: { '--c': hb.color }, 'aria-pressed': String(on),
    'aria-label': `${hb.name} 今日のハンコ${on ? '（押してある）' : ''}`,
    onclick: ev => {
      ev.stopPropagation();
      toggle(hb, t);
      T.render();
      if (hb.log[t]) {
        const b = document.querySelector(`[data-stamp="${hb.id}"]`);
        if (b) b.classList.add('press');
        if (navigator.vibrate) navigator.vibrate(12);
      }
    },
  }, h('span', '済'));
}

function card(hb) {
  const t = T.today(), s = stats(hb);
  const week = h('.week');
  for (let i = 6; i >= 0; i--) {
    const d = T.addDays(t, -i);
    week.append(h('button.wdot' + (hb.log[d] ? '.on' : '') + (i === 0 ? '.today' : ''), {
      type: 'button', 'aria-label': `${T.fmt(d, 'mdw')} ${hb.log[d] ? '押してある' : 'まだ'}`, 'aria-pressed': String(!!hb.log[d]),
      onclick: () => { toggle(hb, d); T.render(); },
    }, h('i'), h('small', T.WD[T.parse(d).getDay()])));
  }
  const dayN = Math.max(1, T.diffDays(hb.since, t) + 1);
  let foot = null;
  if (hb.log[t]) foot = h('.habit-foot', memoBox(hb, t));
  else {
    const last = noted(hb)[0];
    if (last) foot = h('.habit-foot.last',
      h('span', h('small', `前回 ${T.fmt(last, 'md')}`), hb.notes[last]),
      h('button.btn.small', { type: 'button', onclick: () => {
        hb.log[t] = 1; notes(hb)[t] = hb.notes[last]; T.save(); T.render();
        const b = document.querySelector(`[data-stamp="${hb.id}"]`);
        if (b) b.classList.add('press');
        if (navigator.vibrate) navigator.vibrate(12);
      } }, '同じ内容で押す'));
  }
  return h('article.habit', { style: { '--c': hb.color } },
    h('.habit-top',
      h('button.habit-name', { type: 'button', onclick: () => detail(hb.id) },
        h('b', hb.name),
        h('span.quiet', `${T.fmt(hb.since, 'md')}から ${dayN}日目`)),
      stamp(hb, true)),
    h('.habit-mid', week,
      h('.habit-num', h('span', h('b', s.total), h('small', '回')),
        hb.goal ? h('span.quiet', `今週 ${s.wk}/${hb.goal}`) : null)),
    foot);
}

function detail(id) {
  const body = h('div');
  let sheet, sel = T.today();
  const draw = () => {
    const hb = H().find(x => x.id === id);
    body.textContent = '';
    if (!hb) return;
    const s = stats(hb), t = T.today();
    body.style.setProperty('--c', hb.color);
    const grid = h('.hgrid');
    const start = T.addDays(s.mon, -7 * 15);
    for (let i = 0; i < 7 * 16; i++) {
      const d = T.addDays(start, i);
      // 縦が曜日、横が週になるよう grid-auto-flow: column で並べる
      grid.append(d > t ? h('span') : h('button' + (hb.log[d] ? '.on' : '') + (noteOf(hb, d) ? '.memo' : '') + (d === t ? '.today' : '') + (d === sel ? '.sel' : ''), {
        type: 'button', title: T.fmt(d, 'mdw'), 'data-d': d, 'aria-label': `${T.fmt(d, 'mdw')} ${hb.log[d] ? '押してある' : 'まだ'}${noteOf(hb, d) ? '　' + noteOf(hb, d) : ''}`,
        'aria-pressed': String(d === sel),
        onclick: () => { sel = d; draw(); },
      }));
    }
    // えらんだ日
    const cellOf = () => grid.querySelector(`[data-d="${sel}"]`);
    const tg = h('button.btn.small' + (hb.log[sel] ? '.pri' : ''), { type: 'button', onclick: () => { toggle(hb, sel); draw(); T.render(); } },
      hb.log[sel] ? '押した' : 'まだ押してない');
    const day = h('.hday',
      h('.hday-top', h('b', sel === t ? `今日 ${T.fmt(sel, 'mdw')}` : T.fmt(sel, 'mdw')), tg),
      memoBox(hb, sel, {
        onFill: () => { tg.classList.add('pri'); tg.textContent = '押した'; T.render(); },
        onChange: () => { const c = cellOf(); if (c) { c.classList.toggle('on', !!hb.log[sel]); c.classList.toggle('memo', !!noteOf(hb, sel)); } },
        onCommit: () => draw(),
      }));
    // メモの記録
    const list = noted(hb).slice(0, 30);
    const hist = list.length ? h('section.block', h('h2', 'メモの記録'),
      list.map(d => h('button.hnote' + (d === sel ? '.sel' : ''), { type: 'button', onclick: () => { sel = d; draw(); body.closest('.sheet').scrollTo({ top: 0, behavior: 'smooth' }); } },
        h('time', T.fmt(d, 'mdw'), d.slice(0, 4) !== t.slice(0, 4) ? h('small', d.slice(0, 4)) : null), h('span', hb.notes[d])))) : null;
    const facts = [
      s.cur >= 2 && ['いまの連続', `${s.cur}日`],
      s.best >= 2 && ['最長', `${s.best}日`],
      ['もどってきた', `${s.back}回`],
      hb.goal ? ['今週', `${s.wk} / ${hb.goal}`] : null,
    ].filter(Boolean);
    body.append(
      h('.hero-num', T.dots(String(s.total)), h('span', '回 押した')),
      h('p.quiet.center', `${T.fmt(hb.since, 'ymd')}から。空いた日は数えない。`),
      h('.facts', facts.map(([k, v]) => h('div', h('small', k), h('b', v)))),
      h('p.quiet', 'この16週間。日を押すと、その日のハンコとメモを直せる'),
      grid, day, hist,
      h('.form-actions',
        h('button.btn.ghost.danger', { type: 'button', onclick: async () => {
          if (!await T.confirm(`「${hb.name}」を記録ごと消す？`, '消す', true)) return;
          T.S.habits = H().filter(x => x.id !== id); T.save(); sheet.close(); T.render();
        } }, '削除'),
        h('button.btn.ghost', { type: 'button', onclick: () => { hb.rest = !hb.rest; T.save(); sheet.close(); T.render(); T.toast(hb.rest ? 'お休みにした。いつでも再開できる' : '再開した'); } }, hb.rest ? '再開する' : 'お休みにする'),
        h('button.btn', { type: 'button', onclick: () => { sheet.close(); edit(hb); } }, '編集')));
  };
  draw();
  const hb = H().find(x => x.id === id);
  sheet = T.sheet({ title: hb ? hb.name : '', content: body });
}

function edit(hb) {
  T.form({
    title: hb ? '編集' : 'つづけたいこと',
    values: hb ? { name: hb.name, goal: hb.goal || 0, since: hb.since, color: hb.color } : { goal: 0, since: T.today(), color: HC[H().length % HC.length] },
    fields: [
      { k: 'name', label: 'なにを', placeholder: '筋トレ、散歩、ストレッチ…', required: true },
      { k: 'goal', label: 'ゆるい目安', type: 'chips', options: [[0, '決めない'], [1, '週1'], [2, '週2'], [3, '週3'], [5, '週5'], [7, '毎日']], hint: '届かなくても何も起きない。ただの目印' },
      { k: 'since', label: 'いつから', type: 'date', max: T.today() },
      { k: 'color', label: 'ハンコの色', type: 'color', options: HC.map(c => [c, c]) },
    ],
    submit: hb ? '保存する' : 'はじめる',
    onSubmit: v => {
      const since = v.since && v.since <= T.today() ? v.since : T.today();
      if (hb) Object.assign(hb, { name: v.name.trim(), goal: Number(v.goal) || 0, since, color: v.color });
      else H().push({ id: T.uid(), name: v.name.trim(), goal: Number(v.goal) || 0, since, color: v.color, log: {} });
      T.save(); T.render();
    },
  });
}

T.views.habits = {
  render(root, a = []) {
    const act = H().filter(x => !x.rest), rest = H().filter(x => x.rest), t = T.today();
    const tab = a[0] === 'goals' ? 'goals' : 'habits';
    root.append(T.head('つづける'), T.seg([['habits', 'つづける'], ['goals', '目標']], tab, v => T.go(v === 'goals' ? 'habits/goals' : 'habits')));
    if (tab === 'goals') { T.goals.render(root); return; }
    if (!H().length) {
      root.append(T.empty('やった日にハンコを押すだけ。空いた日は数えないし、途切れても何も減らない。', 'ひとつ作る', () => edit()));
    } else {
      const doneN = act.filter(x => x.log[t]).length;
      root.append(h('p.lead', act.length ? `今日は ${doneN} / ${act.length}。押した日だけが残っていく。` : 'いまは全部お休み中。'));
      act.forEach(hb => root.append(card(hb)));
      if (rest.length) root.append(h('section.block', h('h2', 'お休み中'),
        rest.map(hb => h('button.erow', { type: 'button', onclick: () => detail(hb.id) },
          h('i.erow-dot', { style: { '--c': hb.color } }),
          h('span.erow-body', h('span.erow-text', hb.name)),
          h('span.quiet', `${stats(hb).total}回`)))));
    }
    root.append(T.fab('つづけたいことを足す', () => edit()));
  },
  stamp, stats, noteOf, active: () => H().filter(x => !x.rest),
};
})();
