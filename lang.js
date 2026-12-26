// The language of the page. Loaded in the head, before the first paint, so that the page does not flash in the other one.
(function () {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('tew_lang'); } catch (e) {}
  root.lang = saved === 'ru' || saved === 'en' ? saved : (navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'en';

  document.addEventListener('DOMContentLoaded', () => {
    const buttons = document.querySelectorAll('.tongue button');
    // The title of the tab is written in Russian in the page itself, and in English beside it.
    const russian = document.title;
    const mark = () => {
      document.title = root.lang === 'en' && root.dataset.title ? root.dataset.title : russian;
      buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === root.lang));
    };
    buttons.forEach((b) => b.addEventListener('click', () => {
      root.lang = b.dataset.lang;
      try { localStorage.setItem('tew_lang', root.lang); } catch (e) {}
      mark();
      dispatchEvent(new Event('language'));
    }));
    mark();
  });
})();
