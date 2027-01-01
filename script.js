const clock = document.querySelector("#clock");
const year = document.querySelector("#year");
const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#main-navigation");
const labPulse = document.querySelector("#lab-pulse");
const labId = document.querySelector("#lab-id");
const labLog = document.querySelector("#lab-log");

function updateClock() {
  if (!clock) return;
  clock.textContent = `${new Date().toISOString().slice(11, 19)} UTC`;
}

if (year) year.textContent = new Date().getFullYear();
updateClock();
if (clock) setInterval(updateClock, 1000);

if (labPulse) {
  const messages = [
    "Research in motion",
    "Signal / analyzing",
    "System / observing",
    "Coffee / investigating"
  ];
  let messageIndex = 0;
  labPulse.addEventListener("click", () => {
    messageIndex = (messageIndex + 1) % messages.length;
    labPulse.textContent = messages[messageIndex];
  });
}

function openLabLog(message) {
  if (!labLog || labLog.open) return;
  const logMessage = labLog.querySelector("[data-log-message]");
  if (logMessage) logMessage.textContent = message;
  labLog.showModal();
}

if (labId) {
  let activations = 0;
  let resetTimer;
  labId.addEventListener("click", () => {
    activations += 1;
    clearTimeout(resetTimer);
    if (activations >= 5) {
      activations = 0;
      openLabLog("Five clicks to inspect an identifier. That’s either excellent research discipline or a very specific kind of curiosity.");
    } else {
      resetTimer = setTimeout(() => { activations = 0; }, 1800);
    }
  });
}

if (labLog) {
  document.addEventListener("keydown", (event) => {
    const konami = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    if (event.key === "Escape" || event.metaKey || event.ctrlKey || event.altKey) return;
    const progress = Number(document.body.dataset.konamiProgress || 0);
    const nextProgress = event.key.toLowerCase() === konami[progress]?.toLowerCase() ? progress + 1 : Number(event.key.toLowerCase() === konami[0].toLowerCase());
    document.body.dataset.konamiProgress = String(nextProgress);
    if (nextProgress === konami.length) {
      document.body.dataset.konamiProgress = "0";
      openLabLog("Konami sequence recognized. Quantum mechanics was consulted. It was unhelpful. The research continues.");
    }
  });

  labLog.addEventListener("click", (event) => {
    if (event.target === labLog) labLog.close();
  });
  labLog.querySelector(".lab-log-close")?.addEventListener("click", () => labLog.close());
  labLog.querySelector('a[href^="#"]')?.addEventListener("click", () => labLog.close());
}

if (menuToggle && navigation) {
  const closeMenu = () => {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation");
    navigation.classList.remove("is-open");
  };

  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
    navigation.classList.toggle("is-open", !isOpen);
  });

  navigation.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

const filterButtons = [...document.querySelectorAll(".filter-button")];
const researchCards = [...document.querySelectorAll(".research-grid article[data-categories]")];
const filterCount = document.querySelector(".filter-count");

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.filter;
    let visibleCount = 0;

    filterButtons.forEach((item) => {
      const isActive = item === button;
      item.classList.toggle("is-active", isActive);
      item.setAttribute("aria-pressed", String(isActive));
    });

    researchCards.forEach((card) => {
      const categories = card.dataset.categories.split(" ");
      const isVisible = filter === "all" || categories.includes(filter);
      card.hidden = !isVisible;
      if (isVisible) visibleCount += 1;
    });

    if (filterCount) {
      filterCount.textContent = `Showing ${visibleCount} research ${visibleCount === 1 ? "area" : "areas"}`;
    }
  });
});

document.querySelectorAll(".card-explore").forEach((button) => {
  button.addEventListener("click", () => {
    const insight = button.nextElementSibling;
    if (!insight) return;
    const isExpanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!isExpanded));
    button.innerHTML = isExpanded
      ? 'Open research question <span aria-hidden="true">↗</span>'
      : 'Close research question <span aria-hidden="true">−</span>';
    insight.hidden = isExpanded;
  });
});

document.querySelectorAll('[role="tablist"]:not(.trace-steps)').forEach((tabList) => {
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];

  function activateTab(selectedTab, moveFocus = false) {
    tabs.forEach((tab) => {
      const isSelected = tab === selectedTab;
      tab.setAttribute("aria-selected", String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.hidden = !isSelected;
    });

    if (moveFocus) selectedTab.focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      let nextIndex;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      activateTab(tabs[nextIndex], true);
    });
  });
});

const traceTabs = [...document.querySelectorAll(".trace-steps [role=tab]")];
const traceCounter = document.querySelector(".trace-counter");
const traceProgress = document.querySelector("#trace-progress-fill");
const traceVisited = new Set([0]);

function activateTraceStep(index, moveFocus = false) {
  const selectedTab = traceTabs[index];
  if (!selectedTab) return;
  traceTabs.forEach((tab, tabIndex) => {
    const isSelected = tabIndex === index;
    tab.setAttribute("aria-selected", String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
    tab.classList.toggle("is-visited", traceVisited.has(tabIndex));
    const panel = document.getElementById(tab.getAttribute("aria-controls"));
    if (panel) panel.hidden = !isSelected;
  });
  traceVisited.add(index);
  selectedTab.classList.add("is-visited");
  if (traceCounter) traceCounter.textContent = `Path position / ${index + 1} of ${traceTabs.length} · ${traceVisited.size} visited`;
  if (traceProgress) traceProgress.style.width = `${((index + 1) / traceTabs.length) * 100}%`;
  if (moveFocus) selectedTab.focus();
}

traceTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateTraceStep(index));
  tab.addEventListener("keydown", (event) => {
    let nextIndex;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % traceTabs.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + traceTabs.length) % traceTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = traceTabs.length - 1;
    else return;
    event.preventDefault();
    activateTraceStep(nextIndex, true);
  });
});

if (traceTabs.length) activateTraceStep(0);

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-revealed");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });

  document.querySelectorAll(
    ".mission-copy, .vision-copy, .research-grid article, .project-card, .roadmap-list li, .trace-panel, .stage-panel, .tab-panel, .watch-panel"
  ).forEach((element) => {
    element.classList.add("reveal-on-scroll");
    revealObserver.observe(element);
  });
}
