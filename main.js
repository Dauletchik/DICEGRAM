// main.js: модалки, тосты, нулевой баланс
// Лежит рядом с index.html и style.css

const overlay = document.getElementById("modal-mode");
const toastEl = document.getElementById("toast");
const startBtn = document.getElementById("start-btn");

function openModal(modal) {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeModal(modal) {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

let toastTimer = null;
export function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

// START открывает выбор режима
startBtn.addEventListener("click", () => openModal(overlay));

// Крестик и клик по затемнению закрывают окно
overlay.querySelector("[data-close]").addEventListener("click", () => closeModal(overlay));
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeModal(overlay);
});

// Выбор режима пока просто закрывает окно
overlay.querySelectorAll("[data-mode-pick]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(overlay));
});

// Любая покупка или пополнение при нулевом балансе
document.querySelectorAll("[data-buy]").forEach((btn) => {
  btn.addEventListener("click", () => showToast("Недостаточно средств"));
});
