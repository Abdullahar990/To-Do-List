// Wide screens: the filter sits in the top bar. A plain script, so it moves before the first paint.
(() => {
  const wide = matchMedia('(min-width: 700px)');
  const filters = document.getElementById('filters');
  const home = filters.parentElement;
  const place = () => {
    if (wide.matches) document.getElementById('options').before(filters);
    else home.append(filters);
    filters.classList.toggle('glass', !wide.matches);
  };
  place();
  wide.addEventListener('change', place);
})();
