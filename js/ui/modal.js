// Fenêtres simples (alerte, confirmation, contenu libre).
export function openModal(html, { onClick, dismiss = true } = {}) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet">${html}</div>`;
  const close = () => m.remove();
  m.addEventListener('click', e => {
    if (dismiss && e.target === m) return close();
    const b = e.target.closest('[data-act]');
    if (b && onClick) onClick(b.dataset.act, b, close);
  });
  document.body.appendChild(m);
  return { el: m, close };
}

export function confirmBox(title, text, yes = 'Oui', no = 'Annuler', danger = false) {
  return new Promise(res => {
    openModal(`<h2>${title}</h2><p>${text}</p><button class="btn ${danger ? 'red' : ''}" data-act="y">${yes}</button><button class="btn ghost" data-act="n">${no}</button>`,
      { onClick: (a, _b, close) => { close(); res(a === 'y'); } });
  });
}
