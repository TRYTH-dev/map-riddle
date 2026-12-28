// Japanese strings are the source text. Keep source values per DOM node so switching
// language updates an open popup or a graded answer without restarting the page.
(() => {
  "use strict";
  const catalog = window.KobeMessages;
  const supported = ["ja", "zh-CN", "ko", "en"];
  const key = "kobe_language";
  let language = "ja";
  try {
    const legacy = localStorage.getItem("app_lang");
    const saved = localStorage.getItem(key) || (legacy === "zh" ? "zh-CN" : legacy);
    if (supported.includes(saved)) language = saved;
  } catch (_) { /* The selector also works without browser storage. */ }
  document.documentElement.lang = language;
  const cache = new WeakMap();
  const attributes = ["placeholder", "aria-label", "title", "alt"];
  const skip = 'script,style,textarea,[contenteditable="true"],[data-language] option';
  const formats = [
    [/^(\d+)コインを受け取りました$/, '您获得了 $1 枚金币', '코인 $1개를 받았습니다', 'Coins earned: $1'],
    [/^(\d+) \/ (\d+) 問目$/, '第$1题 / 共$2题', '$2문제 중 $1번', "Question $1 of $2"],
    [/^(\d+) 問中 (\d+) 問正解！$/, '共$1题，答对$2题！', '총 $1문제 중 $2문제 정답!', "You got $2 out of $1 right!"],
    [/^❌ 不正解（正解は (\d+) 番）$/, '❌ 答错了（正确答案是第$1项）', '❌ 오답입니다 (정답은 $1번)', "\u274c Incorrect (the correct answer is option $1)"],
    [/^全国完全制覇まであと (\d+) 箇所$/, '再收集 $1 枚即可集齐全国徽章', '전국 배지를 모두 모으려면 $1곳 남았어요', "Badges left to collect: $1"],
    [/^圏内OK！（現在地から ([\d.]+)m）$/, '已进入答题范围（距你 $1 米）', '도전 가능! (현재 위치에서 $1m)', "In range! You are $1 m away."],
    [/^あと ([\d.]+)m 近づこう（現在 ([\d.]+)m）$/, '再靠近 $1 米即可答题（当前距离 $2 米）', '$1m 더 가까이 가세요 (현재 거리 $2m)', "Move $1 m closer (currently $2 m away)."],
    [/^半径([\d.]+)m以内で挑戦可能$/, '在 $1 米范围内可答题', '반경 $1m 안에서 도전 가능', "Get within $1 m to play"],
    [/^ピンから離れています（現在 ([\d.]+)m \/ 許可 ([\d.]+)m 以内）。$/, '距离景点 $1 米，请进入 $2 米范围内再挑战。', '현재 거리는 $1m입니다. $2m 안으로 이동해 주세요.', "You are $1 m away. Move within $2 m of the pin to play."],
    [/^(\d+)件の施設を表示中$/, '正在显示 $1 个地点', '시설 $1곳 표시 중', "Nearby places shown: $1"],
    [/^スポット ID: (\d+)$/, '景点编号：$1', '관광지 ID: $1', "Attraction ID: $1"],
    [/^出典: Wikipedia「(.+)」$/, '来源：维基百科「$1」', '출처: 위키백과 「$1」', 'Source: Wikipedia "$1"']
  ];
  function text(source) {
    if (language === "ja") return source;
    const col = supported.indexOf(language) - 1;
    const pair = catalog[source];
    if (Array.isArray(pair)) return pair[col];
    for (const [regex, ...translations] of formats) {
      if (regex.test(source)) return source.replace(regex, translations[col]);
    }
    // Answer numbering, filter counters and image descriptions belong to the UI,
    // while the label itself is shared with map pins and quiz titles.
    const award = source.match(/^(.+?) 「(.+)」を獲得しました！スタンプ帳で確認できます。$/u);
    if (award) {
      const name = text(award[2]);
      return award[1] + " " + [`获得了「${name}」！可前往徽章册查看。`, `‘${name}’ 획득! 스탬프북에서 확인하세요.`, `You earned the ${name}! Find it in your stamp book.`][col];
    }
    const choice = source.match(/^(\d+\. )(.*)$/s);
    if (choice) return choice[1] + text(choice[2]);
    const filter = source.match(/^(.+?)( \(\d+(?:\/\d+)?\))$/);
    if (filter) return text(filter[1]) + filter[2];
    if (source.endsWith(" バッジ")) return text(source.slice(0, -4)) + ["徽章", " 배지", " badge"][col];
    return source;
  }
  function searchTerm(input) {
    if (!input) return "観光";
    const match = Object.entries(catalog).find(([, translations]) => translations.some(value => value.toLowerCase() === input.toLowerCase()));
    return match ? match[0] : input;
  }
  function field(node, slot, value, write) {
    if (!value || !value.trim()) return;
    const entries = cache.get(node) || new Map();
    const old = entries.get(slot);
    const original = old && value === old.output ? old.original : value;
    const result = text(original.trim());
    const output = original.slice(0, original.length - original.trimStart().length) + result + original.slice(original.trimEnd().length);
    entries.set(slot, {original, output});
    cache.set(node, entries);
    if (value !== output) write(output);
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.parentElement || node.parentElement.closest(skip)) return;
      field(node, "text", node.data, value => { node.data = value; });
    } else if (node.nodeType === Node.ELEMENT_NODE && !node.closest(skip)) {
      for (const name of attributes) {
        if (node.hasAttribute(name)) field(node, name, node.getAttribute(name), value => node.setAttribute(name, value));
      }
      for (const child of node.childNodes) visit(child);
    }
  }
  function setLanguage(next) {
    if (!supported.includes(next)) return;
    language = next;
    document.documentElement.lang = next;
    try { localStorage.setItem(key, next); } catch (_) {}
    document.cookie = key + "=" + next + "; Path=/; SameSite=Lax; Max-Age=31536000";
    for (const select of document.querySelectorAll("[data-language]")) select.value = next;
    visit(document.documentElement);
  }
  window.KobeLanguage = {text, searchTerm};
  document.addEventListener("DOMContentLoaded", () => {
    setLanguage(language);
    document.addEventListener("change", event => {
      if (event.target.matches("[data-language]")) setLanguage(event.target.value);
    });
    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === "childList") change.addedNodes.forEach(visit);
        else visit(change.target);
      }
    }).observe(document.documentElement, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes});
  });
  window.addEventListener("pageshow", () => {
    try { const saved = localStorage.getItem(key); if (saved && saved !== language) setLanguage(saved); } catch (_) {}
  });
})();
