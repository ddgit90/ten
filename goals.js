/* 点々 — 目標（一度届いたら終わるもの。くり返すことは「つづける」） */
(() => {
'use strict';
const { h } = T;
const G = () => T.S.goals || (T.S.goals = []);
const KINDS = [['once', 'できたかどうか'], ['count', '数で測る'], ['steps', 'ステップに分ける']];

/* ---------- 期限 ---------- */
const monthEnd = () => { const d = new Date(); return T.ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const yearEnd = () => `${new Date().getFullYear()}-12-31`;
const nextMonthEnd = () => { const d = new Date(); return T.ymd(new Date(d.getFullYear(), d.getMonth() + 2, 0)); };
function dueMode(due) {
  if (!due) return '';
  if (due === monthEnd()) return 'month';
  if (due === yearEnd()) return 'year';
  return 'date';
}
function dueFrom(v) {
  if (v.dueMode === 'month') return monthEnd();
  if (v.dueMode === 'year') return yearEnd();
  if (v.dueMode === 'date') return v.due && v.due >= T.today() ? v.due : (v.due || '');
  return '';
}
const dueFields = (v, label = '期限') => [
  { k: 'dueMode', label, type: 'chips', options: [['', 'なし'], ['month', '今月中'], ['year', '年内'], ['date', '日付を選ぶ']], redraw: true },
  v.dueMode === 'date' && { k: 'due', label: '日付', type: 'date' },
];
const late = g => g.status === 'doing' && g.due && g.due < T.today();
function dueText(g) {
  if (!g.due) return '期限なし';
  const n = T.diffDays(T.today(), g.due);
  const thisYear = g.due.slice(0, 4) === T.today().slice(0, 4);
  const yr = g.due.slice(5) === '12-31' ? (thisYear ? '年内' : `${g.due.slice(0, 4)}年内`) : `${thisYear ? T.fmt(g.due, 'md') : T.fmt(g.due, 'ymd')}まで`;
  if (n < 0) return `${T.fmt(g.due, 'md')}が期限だった`;
  if (n === 0) return '今日まで';
  return `${yr}・あと${n}日`;
}

/* ---------- 進み具合 ---------- */
const linkHabit = g => g.link && g.link.startsWith('habit:') ? T.S.habits.find(x => x.id === g.link.slice(6)) : null;
const linkAcc = g => g.link && g.link.startsWith('money:') ? T.S.money.accounts.find(x => x.id === g.link.slice(6)) : null;
function prog(g) {
  if (g.kind === 'once') return { now: g.status === 'done' ? 1 : 0, max: 1 };
  if (g.kind === 'steps') return { now: g.steps.filter(s => s.done).length, max: g.steps.length };
  let now = Number(g.progress) || 0;
  const hb = linkHabit(g), a = linkAcc(g);
  if (hb) now = Object.keys(hb.log).filter(d => d >= g.created).length;
  else if (a) now = Math.max(0, a.balance);
  return { now, max: Math.max(1, Number(g.target) || 1) };
}
const isMoney = g => !!linkAcc(g) || g.unit === '円';
const numText = (g, n) => isMoney(g) ? T.yen(n) : `${n.toLocaleString('ja-JP')}${g.unit || ''}`;
function progText(g) {
  const p = prog(g);
  if (g.kind === 'steps') return p.max ? `${p.now} / ${p.max} ステップ` : 'ステップはまだない';
  return `${numText(g, p.now)} / ${numText(g, p.max)}`;
}
const reached = g => g.kind !== 'once' && prog(g).max > 0 && prog(g).now >= prog(g).max && (g.kind !== 'steps' || g.steps.length > 0);
function bar(g) {
  const p = prog(g), N = 20, on = p.max ? Math.min(N, Math.round(p.now / p.max * N)) : 0;
  const el = h('.gbar', { role: 'img', 'aria-label': progText(g) });
  for (let i = 0; i < N; i++) el.append(h('i' + (i < on ? '.on' : '')));
  return el;
}
const tookDays = g => Math.max(0, T.diffDays(g.created, g.doneAt || T.today()));

/* ---------- 作る・直す ---------- */
function edit(g) {
  const habits = T.S.habits.filter(x => !x.rest || (g && g.link === 'habit:' + x.id));
  const accs = T.S.money.accounts;
  const links = [['', '手で数える'], ...habits.map(x => ['habit:' + x.id, `つづける「${x.name}」のハンコ`]), ...accs.map(a => ['money:' + a.id, `お金「${a.name}」の残高`])];
  T.form({
    title: g ? '目標を直す' : '目標',
    values: g ? { ...g, dueMode: dueMode(g.due), stepsText: '' } : { kind: 'once', dueMode: '', link: '', unit: '', stepsText: '' },
    fields: v => [
      { k: 'name', label: 'なにを', required: true, placeholder: '免許を取る、本を12冊読む、10万円貯める…' },
      { k: 'why', label: 'なんで', type: 'textarea', rows: 2, placeholder: '叶ったらどうなる？ あとで見返すと効く' },
      ...dueFields(v),
      { k: 'kind', label: '測り方', type: 'chips', options: KINDS, redraw: true },
      v.kind === 'count' && { k: 'target', label: 'いくつで達成', type: 'number', placeholder: '100', required: true },
      v.kind === 'count' && { k: 'link', label: 'どうやって数える', type: 'select', options: links, redraw: true,
        hint: String(v.link || '').startsWith('habit:') ? '目標を作った日からのハンコを数える' : String(v.link || '').startsWith('money:') ? 'その置き場所の残高がそのまま進み具合になる' : '詳しい画面の＋で増やす' },
      v.kind === 'count' && !v.link && { k: 'unit', label: '単位', placeholder: '冊、回、本、km…' },
      v.kind === 'steps' && !g && { k: 'stepsText', label: 'ステップ', type: 'textarea', rows: 4, placeholder: '1行に1つ。あとから足せる' },
    ],
    submit: g ? '保存する' : '目標にする',
    onDelete: g ? () => { T.S.goals = G().filter(x => x.id !== g.id); T.save(); T.render(); } : null,
    onSubmit: v => {
      const rec = {
        name: v.name.trim(), why: String(v.why || '').trim(), due: dueFrom(v), kind: v.kind,
        target: v.kind === 'count' ? Math.max(1, Math.round(Number(v.target) || 1)) : 0,
        link: v.kind === 'count' ? (v.link || '') : '',
        unit: v.kind === 'count' ? (String(v.link || '').startsWith('money:') ? '円' : String(v.link || '').startsWith('habit:') ? '回' : String(v.unit || '').trim()) : '',
      };
      if (g) { Object.assign(g, rec); if (g.kind === 'steps' && !g.steps) g.steps = []; }
      else {
        const steps = v.kind === 'steps' ? String(v.stepsText || '').split('\n').map(s => s.trim()).filter(Boolean).map(t => ({ id: T.uid(), t, done: false })) : [];
        G().push({ id: T.uid(), created: T.today(), status: 'doing', progress: 0, steps, ...rec });
      }
      T.save(); T.render();
    },
  });
}

/* ---------- 達成・手放す・見直す ---------- */
function achieve(g, after) {
  T.form({
    title: `「${g.name}」達成`,
    values: { date: T.today(), note: '' },
    fields: [
      { k: 'note', label: 'いまの気持ちをひとこと', type: 'textarea', rows: 2, placeholder: '書かなくてもいい' },
      { k: 'date', label: '達成した日', type: 'date', max: T.today() },
    ],
    submit: '達成にする',
    onSubmit: v => {
      g.status = 'done';
      g.doneAt = v.date && v.date <= T.today() ? v.date : T.today();
      g.note = String(v.note || '').trim();
      T.save(); T.render(); if (after) after();
      T.toast(`達成。${tookDays(g)}日かかった`);
    },
  });
}
function letGo(g, after) {
  T.form({
    title: `「${g.name}」を手放す`,
    values: { reason: '', lesson: '' },
    fields: [
      { k: 'reason', label: 'なんで手放す？', type: 'textarea', rows: 3, placeholder: '書かなくてもいい。優先が変わった、思ってたのと違った…' },
      { k: 'lesson', label: '教訓にするなら、ひとことで', placeholder: '空なら教訓には入れない', hint: 'ことばの「教訓」に「気づいた」で入る' },
    ],
    submit: '手放す',
    onSubmit: v => {
      g.status = 'let';
      g.letAt = T.today();
      g.reason = String(v.reason || '').trim();
      const ls = String(v.lesson || '').trim();
      if (ls) T.S.words.push({ id: T.uid(), type: 'lesson', term: ls, reading: '', meaning: `目標「${g.name}」を手放したとき。${g.reason}`.trim(), example: '', thoughts: '', genre: '', src: '', stage: 'noticed', uses: [], created: T.today(), fav: false });
      T.save(); T.render(); if (after) after();
      T.toast(ls ? '手放した。教訓にも入れた' : '手放した');
    },
  });
}
function review(g) {
  const s = T.sheet({
    title: '見直す',
    content: h('.review',
      h('p.lead', `「${g.name}」は${T.fmt(g.due, 'ymd')}が期限だった。どうする？`),
      h('button.review-opt', { type: 'button', onclick: () => {
        s.close();
        T.form({
          title: '期限を延ばす', values: { dueMode: 'date', due: nextMonthEnd() },
          fields: v => dueFields(v, 'あたらしい期限').map(f => f && f.k === 'dueMode' ? { ...f, options: [['month', '今月中'], ['year', '年内'], ['date', '日付を選ぶ']] } : f),
          submit: '延ばす',
          onSubmit: v => { g.due = dueFrom(v); T.save(); T.render(); T.toast('期限を延ばした'); },
        });
      } }, h('b', '延ばす'), h('span', 'まだやりたい。期限だけ変える')),
      h('button.review-opt', { type: 'button', onclick: () => { g.due = ''; T.save(); s.close(); T.render(); T.toast('期限なしにした'); } },
        h('b', '期限なしで続ける'), h('span', 'いつかやる。急がない')),
      h('button.review-opt', { type: 'button', onclick: () => { s.close(); letGo(g); } },
        h('b', '手放す'), h('span', 'いまの自分には要らなかった。それも答え'))),
  });
}

/* ---------- 詳しく ---------- */
function open(id) {
  const body = h('.goal-detail');
  let s;
  const draw = () => {
    const g = G().find(x => x.id === id);
    if (!g) { s.close(); return; }
    body.textContent = '';
    const part = (label, text) => text ? h('.entry-part', h('small', label), h('p', text)) : null;
    const kids = [h('h3', g.name), h('p.quiet', `${T.fmt(g.created, 'ymd')}に立てた　${dueText(g)}`), part('なんで', g.why)];

    if (g.status === 'doing') {
      if (g.kind !== 'once') kids.push(h('.goal-prog', bar(g), h('p.goal-num', progText(g))));
      // 手で数えるとき
      if (g.kind === 'count' && !g.link) {
        const input = h('input.w-price', { type: 'text', inputMode: 'numeric', value: String(g.progress || 0), 'aria-label': 'いまの数' });
        input.addEventListener('change', () => { g.progress = Math.max(0, Math.round(Number(input.value.replace(/[^\d]/g, '')) || 0)); T.save(); T.render(); draw(); });
        kids.push(h('.counter',
          h('button.icon-btn', { type: 'button', 'aria-label': '1つ減らす', onclick: () => { g.progress = Math.max(0, (g.progress || 0) - 1); T.save(); T.render(); draw(); } }, h('span.minus', '−')),
          input,
          h('button.btn.pri', { type: 'button', onclick: () => { g.progress = (g.progress || 0) + 1; T.save(); T.render(); draw(); if (reached(g)) T.toast('届いた。達成にできる'); } }, T.icon('plus'), '1つ進んだ')));
      }
      if (g.kind === 'count' && g.link) {
        const hb = linkHabit(g), a = linkAcc(g);
        kids.push(h('p.quiet', hb ? `つづける「${hb.name}」のハンコで進む（${T.fmt(g.created, 'md')}から数えている）` : a ? `お金「${a.name}」の残高で進む` : 'つないでいた先が消えている。編集で数え方を直して'));
      }
      // ステップ
      if (g.kind === 'steps') {
        const list = h('.clist');
        g.steps.forEach(st => list.append(h('.citem' + (st.done ? '.done' : ''),
          h('button.cbox', { type: 'button', 'aria-label': st.done ? '済みを外す' : '済みにする', 'aria-pressed': String(!!st.done), onclick: () => { st.done = !st.done; T.save(); T.render(); draw(); if (reached(g)) T.toast('全部済んだ。達成にできる'); } }),
          h('span.ctext', st.t),
          h('button.icon-btn.small', { type: 'button', 'aria-label': `${st.t} を消す`, onclick: () => { g.steps = g.steps.filter(x => x !== st); T.save(); T.render(); draw(); } }, T.icon('x')))));
        const ni = h('input', { type: 'text', placeholder: 'ステップを足す', 'aria-label': 'ステップを足す', enterKeyHint: 'done' });
        const addIt = () => { const t = ni.value.trim(); if (!t) { ni.focus(); return; } g.steps.push({ id: T.uid(), t, done: false }); T.save(); T.render(); draw(); body.querySelector('.cadd input').focus(); };
        ni.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addIt(); } });
        list.append(h('.cadd', ni, h('button.btn.small', { type: 'button', onclick: addIt }, '足す')));
        kids.push(list);
      }
      kids.push(h('.form-actions',
        h('button.btn.ghost', { type: 'button', onclick: () => letGo(g, draw) }, '手放す'),
        h('button.btn', { type: 'button', onclick: () => { s.close(); edit(g); } }, '編集'),
        h('button.btn.pri', { type: 'button', onclick: () => achieve(g, draw) }, g.kind === 'once' || reached(g) ? '達成にする' : 'もう達成した')));
    } else if (g.status === 'done') {
      kids.push(h('.goal-done', h('b', T.fmt(g.doneAt, 'ymd') + 'に達成'), h('span', `立ててから${tookDays(g)}日`), g.kind !== 'once' ? h('span', progText(g)) : null),
        part('そのときのひとこと', g.note),
        h('.form-actions', h('button.btn.ghost', { type: 'button', onclick: () => { g.status = 'doing'; delete g.doneAt; T.save(); T.render(); draw(); } }, 'やってるに戻す')));
    } else {
      kids.push(h('p.quiet', `${T.fmt(g.letAt, 'ymd')}に手放した`), part('手放した理由', g.reason),
        h('.form-actions', h('button.btn.ghost', { type: 'button', onclick: () => { g.status = 'doing'; delete g.letAt; T.save(); T.render(); draw(); } }, 'もう一度やる')));
    }
    body.append(...kids.filter(Boolean));
  };
  s = T.sheet({ title: '目標', content: body });
  draw();
}

/* ---------- 一覧 ---------- */
function card(g) {
  const p = prog(g), lt = late(g), rc = reached(g);
  return h('article.goal' + (lt ? '.late' : '') + (rc ? '.ready' : ''),
    h('button.goal-main', { type: 'button', onclick: () => open(g.id) },
      h('b', g.name),
      h('span.goal-due', dueText(g)),
      g.kind !== 'once' ? bar(g) : null,
      g.kind !== 'once' ? h('span.goal-num', progText(g)) : null),
    lt ? h('.goal-acts', h('span.quiet', '期限を過ぎた。急がなくていい'), h('button.btn.small', { type: 'button', onclick: () => review(g) }, '見直す'))
      : rc ? h('.goal-acts', h('span.quiet', '届いた'), h('button.btn.small.pri', { type: 'button', onclick: () => achieve(g) }, '達成にする'))
      : g.kind === 'once' ? h('.goal-acts', h('span'), h('button.btn.small', { type: 'button', onclick: () => achieve(g) }, '達成した'))
      : g.kind === 'count' && !g.link ? h('.goal-acts', h('span'), h('button.btn.small', { type: 'button', onclick: () => { g.progress = (g.progress || 0) + 1; T.save(); T.render(); if (reached(g)) T.toast('届いた。達成にできる'); } }, T.icon('plus'), '1つ進んだ'))
      : null);
}

function render(root) {
  const doing = G().filter(g => g.status === 'doing')
    .sort((a, b) => (late(b) - late(a)) || (a.due || '9999').localeCompare(b.due || '9999') || a.created.localeCompare(b.created));
  const done = G().filter(g => g.status === 'done').sort((a, b) => b.doneAt.localeCompare(a.doneAt));
  const lets = G().filter(g => g.status === 'let').sort((a, b) => b.letAt.localeCompare(a.letAt));
  if (!G().length) {
    root.append(T.empty('免許を取る、本を12冊読む、年内に10万円貯める。一度届いたら終わる目標を置いておく。くり返すことは「つづける」に。', '目標を立てる', () => edit()));
  } else {
    const yr = String(new Date().getFullYear());
    const inYear = doing.filter(g => g.due && g.due.startsWith(yr)).length;
    root.append(h('p.lead', doing.length ? `やってる目標は ${doing.length}個${inYear ? `。そのうち年内に期限があるのは ${inYear}個` : ''}。` : 'やってる目標はいまはない。'));
    doing.forEach(g => root.append(card(g)));
    if (done.length) {
      const box = h('section.block', h('h2', `達成 ${done.length}`));
      let y = '';
      done.forEach(g => {
        if (g.doneAt.slice(0, 4) !== y) { y = g.doneAt.slice(0, 4); box.append(h('h2.month-h', `${y}年`)); }
        box.append(h('button.mrow', { type: 'button', onclick: () => open(g.id) },
          h('span.mrow-main', h('b', g.name), h('small', [T.fmt(g.doneAt, 'md') + 'に達成', `${tookDays(g)}日`, g.note].filter(Boolean).join('　'))),
          h('i.goal-check')));
      });
      root.append(box);
    }
    if (lets.length) root.append(h('section.block', h('h2', `手放した ${lets.length}`),
      lets.map(g => h('button.mrow.let', { type: 'button', onclick: () => open(g.id) },
        h('span.mrow-main', h('b', g.name), h('small', [T.fmt(g.letAt, 'ymd'), g.reason].filter(Boolean).join('　')))))));
  }
  root.append(T.fab('目標を立てる', () => edit()));
}

/* ホームに出す分（期限のある、やってる目標を近い順に） */
const upcoming = () => G().filter(g => g.status === 'doing' && g.due).sort((a, b) => a.due.localeCompare(b.due));
const doneOn = d => G().filter(g => g.status === 'done' && g.doneAt === d);

T.goals = { render, open, bar, dueText, progText, upcoming, doneOn, late };
})();
