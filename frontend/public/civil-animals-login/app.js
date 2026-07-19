const stage = document.getElementById("mascotStage");
const password = document.getElementById("passwordInput");
const form = document.getElementById("loginForm");

function updateEyes(event) {
  const rect = stage.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = Math.max(-5, Math.min(5, ((event.clientX - centerX) / rect.width) * 14));
  const dy = Math.max(-4, Math.min(4, ((event.clientY - centerY) / rect.height) * 12));
  document.documentElement.style.setProperty("--eye-x", `${dx}px`);
  document.documentElement.style.setProperty("--eye-y", `${dy}px`);
}

window.addEventListener("pointermove", updateEyes);

password.addEventListener("focus", () => {
  document.body.classList.add("is-private");
});

password.addEventListener("blur", () => {
  document.body.classList.remove("is-private");
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  form.querySelector("button").textContent = "已进入工作台";
});
