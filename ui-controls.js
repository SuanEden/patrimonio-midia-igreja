(() => {
  "use strict";

  const THEME_KEY = "midia-patrimonio-theme";
  const labels = {
    overview: "Visão geral",
    inventory: "Inventário",
    purchases: "Plano de compras"
  };

  const $ = id => document.getElementById(id);

  function applyTheme(theme) {
    const dark = theme === "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.colorScheme = dark ? "dark" : "light";

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", dark ? "#101722" : "#004561");

    const button = $("themeToggle");
    if (button) {
      button.innerHTML = dark ? "☀ <span>Tema claro</span>" : "◐ <span>Tema escuro</span>";
      button.setAttribute("aria-label", dark ? "Ativar tema claro" : "Ativar tema escuro");
      button.setAttribute("aria-pressed", String(dark));
      button.title = dark ? "Tema claro" : "Tema escuro";
    }
  }

  function exitPresentationIfNeeded() {
    if (!document.body.classList.contains("presentation-mode")) return;
    document.body.classList.remove("presentation-mode");
    const exit = document.querySelector(".presentation-exit");
    if (exit) exit.remove();
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function setView(name) {
    if (!Object.prototype.hasOwnProperty.call(labels, name)) return;

    document.querySelectorAll(".view").forEach(view => {
      const active = view.id === "view-" + name;
      view.classList.toggle("active", active);
      view.setAttribute("aria-hidden", String(!active));
    });

    document.querySelectorAll("[data-view]").forEach(button => {
      const active = button.dataset.view === name;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });

    const breadcrumb = $("breadcrumbCurrent");
    if (breadcrumb) breadcrumb.textContent = labels[name];

    const sidebar = $("sidebar");
    if (sidebar) sidebar.classList.remove("open");

    exitPresentationIfNeeded();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem(THEME_KEY) || "light";
  } catch (error) {
    console.warn("Não foi possível recuperar a preferência de tema.", error);
  }
  applyTheme(savedTheme);

  const requestedView = new URLSearchParams(window.location.search).get("view");
  if (requestedView && Object.prototype.hasOwnProperty.call(labels, requestedView)) {
    setView(requestedView);
  }

  const themeButton = $("themeToggle");
  if (themeButton) {
    themeButton.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        console.warn("Não foi possível salvar a preferência de tema.", error);
      }
    });
  }

  document.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      event.preventDefault();
      setView(viewButton.dataset.view);
      return;
    }

    const goButton = event.target.closest("[data-go]");
    if (goButton) {
      event.preventDefault();
      setView(goButton.dataset.go);
    }
  });
})();
