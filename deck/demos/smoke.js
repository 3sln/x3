// Smoke demo: proves deck/demos/ is wired. Real demos arrive with P1.2.
export default function smoke() {
  const el = document.createElement('p');
  el.textContent = '@3sln/ui smoke demo';
  return el;
}
