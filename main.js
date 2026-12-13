here// main.js: переключение модалок и тосты
// Файл лежит рядом с index.html

const overlay = document.getElementById("modal-mode");
const toastEl = document.getElementById("toast");
const startBtn = document.getElementById("start-btn");

// Открыть модалку выбора режима
function openModal(modal) {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

// Закрыть модалку
function closeModal(modal) {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

// Показать всплывающее сообщение
let toastTimer = null;
export function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

// Кнопка START открывает выбор режима
startBtn.addEventListener("click", () => openModal(overlay));

// Крестик закрывает модалку
overlay.querySelector("[data-close]").addEventListener("click", () => closeModal(overlay));

// Клик по затемнению вне окна тоже закрывает
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeModal(overlay);
});

// Выбор режима пока просто закрывает окно
overlay.querySelectorAll("[data-mode-pick]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(overlay));
});

// Кнопки пополнения и нулевой баланс: покупка всегда не проходит
document.querySelectorAll("[data-buy]").forEach((btn) => {
  btn.addEventListener("click", () => showToast("Недостаточно средств"));
});
