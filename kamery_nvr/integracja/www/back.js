// Przycisk „wstecz” telefonu i przeglądarki zamyka to, co otwarte, zamiast wychodzić ze strony.
// Każde otwarte okno to jeden krok w historii. Ten sam plik działa w panelu i w Home Assistant.
const steps = [];
let busy = 0;
const level = () => history.state?.nvr ?? 0;

/** Wyrównuje historię do liczby otwartych okien. */
function settle() {
  if (busy) return;
  const d = steps.length - level();
  if (d > 0) for (let i = level() + 1; i <= steps.length; i++) history.pushState({...history.state, nvr: i}, '');
  else if (d < 0) {
    busy = setTimeout(() => { busy = 0; if (steps.length > level()) settle(); }, 700);
    history.go(d);
  }
}
addEventListener('popstate', () => {
  const own = busy;
  clearTimeout(busy); busy = 0;
  while (!own && steps.length > level()) {
    const s = steps.pop();
    if (s.leave() === false) { steps.push(s); break; }  // np. niezapisane zmiany
  }
  setTimeout(settle);
});

/** Nowy krok. leave(): co zrobić po „wstecz”, false gdy nie wolno. Zwraca funkcję dla zamknięcia innym sposobem. */
export function step(leave) {
  const s = {leave};
  steps.push(s); settle();
  // Czeka chwilę, bo zaraz po zamknięciu strona może przejść gdzie indziej i wtedy nie ma czego cofać.
  return () => { const i = steps.indexOf(s); if (i >= 0) { steps.splice(i); setTimeout(settle); } };
}

/** Pokazuje okno i pozwala zamknąć je przyciskiem „wstecz”. */
export function show(dlg) {
  if (dlg.open) return;
  dlg.showModal();
  dlg.addEventListener('close', step(() => { if (!dlg.dispatchEvent(new Event('cancel', {cancelable: true}))) return false; dlg.close(); }), {once: true});
}
