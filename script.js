const clock = document.querySelector("#clock");
const year = document.querySelector("#year");
const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#main-navigation");
const labPulse = document.querySelector("#lab-pulse");
const labId = document.querySelector("#lab-id");
const labLog = document.querySelector("#lab-log");
const labBoot = document.querySelector("#lab-boot");
const soundToggle = document.querySelector("#sound-toggle");
const soundLabel = document.querySelector("#sound-label");
const soundStatus = document.querySelector("#sound-status");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let soundPreference = false;
let soundEnabled = false;
let audioContext;
let masterGain;
let ambientOscillators = [];
let transientOscillators = [];

try {
  soundPreference = localStorage.getItem("rql-sound-enabled") === "true";
} catch {
  soundPreference = false;
}

function updateSoundControl() {
  if (!soundToggle || !soundLabel) return;
  const label = soundEnabled ? "Sound on" : soundPreference ? "Resume sound" : "Sound off";
  soundLabel.textContent = label;
  soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  soundToggle.setAttribute("aria-label", soundEnabled ? "Turn sound off" : soundPreference ? "Resume saved sound preference" : "Turn sound on");
  soundToggle.title = soundEnabled ? "Sound is on" : soundPreference ? "Sound is paused; activate to resume" : "Sound is off";
}

function setSoundStatus(message) {
  if (soundStatus) soundStatus.textContent = message;
}

function storeSoundPreference(enabled) {
  soundPreference = enabled;
  try {
    localStorage.setItem("rql-sound-enabled", String(enabled));
  } catch {
    setSoundStatus("Sound preference could not be saved in this browser.");
  }
  updateSoundControl();
}

function playTone(frequency, offset = 0, duration = 0.14, level = 0.04, type = "sine") {
  if (!soundEnabled || !audioContext || !masterGain) return;
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  const start = audioContext.currentTime + offset;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(level, start + 0.018);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(masterGain);
  oscillator.onended = () => transientOscillators = transientOscillators.filter((item) => item !== oscillator);
  transientOscillators.push(oscillator);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.025);
}

function startAmbientTone() {
  if (!audioContext || !masterGain || ambientOscillators.length) return;
  [[55, 0.027], [82.41, 0.009]].forEach(([frequency, level]) => {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, audioContext.currentTime);
    envelope.gain.exponentialRampToValueAtTime(level, audioContext.currentTime + 0.7);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start();
    ambientOscillators.push({ oscillator, envelope });
  });
}

function stopSound() {
  soundEnabled = false;
  storeSoundPreference(false);
  if (audioContext && masterGain) {
    const now = audioContext.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(0, now, 0.035);
    ambientOscillators.forEach(({ oscillator, envelope }) => {
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setTargetAtTime(0, now, 0.035);
      oscillator.stop(now + 0.16);
    });
    transientOscillators.forEach((oscillator) => {
      try {
        oscillator.stop(now);
      } catch {
        // An oscillator may already have completed.
      }
    });
    ambientOscillators = [];
    transientOscillators = [];
  }
  setSoundStatus("Sound off.");
}

async function startSound() {
  if (!AudioContextConstructor) return false;
  try {
    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioContext.destination);
    }
    await audioContext.resume();
  } catch {
    soundEnabled = false;
    storeSoundPreference(false);
    setSoundStatus("Audio could not start in this browser. Sound remains off.");
    return false;
  }

  soundEnabled = true;
  storeSoundPreference(true);
  masterGain.gain.cancelScheduledValues(audioContext.currentTime);
  masterGain.gain.setTargetAtTime(0.42, audioContext.currentTime, 0.08);
  startAmbientTone();
  [392, 523.25, 659.25, 783.99].forEach((frequency, index) => playTone(frequency, index * 0.13, 0.22, 0.025));
  setSoundStatus("Sound on. A quiet lab tone is active; use the audio control to pause.");
  return true;
}

if (soundToggle) {
  if (!AudioContextConstructor) {
    soundToggle.disabled = true;
    soundToggle.title = "Audio is not supported by this browser";
    soundToggle.setAttribute("aria-label", "Audio unavailable");
    soundToggle.setAttribute("aria-pressed", "false");
    if (soundLabel) soundLabel.textContent = "Audio unavailable";
    setSoundStatus("Audio is not supported by this browser.");
  } else {
    updateSoundControl();
    if (soundPreference) setSoundStatus("Saved sound preference is paused. Activate the audio control to resume.");
    soundToggle.addEventListener("click", async () => {
      if (soundEnabled) {
        stopSound();
      } else {
        soundToggle.disabled = true;
        try {
          await startSound();
        } finally {
          soundToggle.disabled = false;
        }
      }
    });
  }
}

document.addEventListener("click", (event) => {
  if (!soundEnabled || !(event.target instanceof Element)) return;
  const control = event.target.closest("button, a, summary");
  if (!control || control === soundToggle || control.id === "shield-activate" || control.id === "shield-stop") return;
  playTone(760, 0, 0.035, 0.012);
});

const shieldActivate = document.querySelector("#shield-activate");
const shieldStop = document.querySelector("#shield-stop");
const shieldSequence = document.querySelector("#shield-sequence");
const shieldSequenceStatus = document.querySelector("#shield-sequence-status");
let shieldSequenceTimer;

function setShieldSequenceStage(index) {
  const stages = [...(shieldSequence?.querySelectorAll("[data-stage]") || [])];
  if (index >= stages.length) {
    stages.forEach((stage) => {
      stage.classList.remove("is-active");
      stage.classList.add("is-complete");
    });
    restoreShieldSequenceButton();
    if (shieldStop) shieldStop.hidden = true;
    if (shieldSequenceStatus) shieldSequenceStatus.textContent = "SHIELD ACTIVE / sequence complete / illustrative only";
    return;
  }

  stages.forEach((stage, stageIndex) => {
    stage.classList.toggle("is-complete", stageIndex < index);
    stage.classList.toggle("is-active", stageIndex === index);
  });
  const label = stages[index].textContent.trim().toUpperCase();
  if (shieldSequenceStatus) shieldSequenceStatus.textContent = `${label} / illustrative only`;
  const activationTones = [196, 261.63, 329.63, 392, 523.25];
  playTone(activationTones[index], 0, 0.24, 0.045);
  if (index === activationTones.length - 1) {
    playTone(659.25, 0.08, 0.28, 0.025);
  }
  shieldSequenceTimer = setTimeout(() => setShieldSequenceStage(index + 1), 620);
}

function restoreShieldSequenceButton() {
  if (!shieldActivate) return;
  const returnFocus = document.activeElement === shieldStop;
  shieldActivate.hidden = false;
  shieldActivate.setAttribute("aria-pressed", "false");
  shieldActivate.innerHTML = 'Run illustrative activation sequence <span aria-hidden="true">↗</span>';
  if (returnFocus) shieldActivate.focus();
}

function stopShieldSequence() {
  clearTimeout(shieldSequenceTimer);
  shieldSequence?.querySelectorAll("[data-stage]").forEach((stage) => stage.classList.remove("is-active", "is-complete"));
  restoreShieldSequenceButton();
  if (shieldStop) shieldStop.hidden = true;
  if (shieldSequenceStatus) shieldSequenceStatus.textContent = "Sequence stopped / illustrative only";
}

shieldActivate?.addEventListener("click", () => {
  clearTimeout(shieldSequenceTimer);
  shieldSequence?.querySelectorAll("[data-stage]").forEach((stage) => stage.classList.remove("is-active", "is-complete"));
  shieldActivate.setAttribute("aria-pressed", "true");
  shieldActivate.textContent = "Restart illustrative sequence";
  if (shieldStop) shieldStop.hidden = false;
  setShieldSequenceStage(0);
});
shieldStop?.addEventListener("click", stopShieldSequence);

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
  playTone(220, 0, 0.28, 0.045);
  playTone(659.25, 0.12, 0.22, 0.025);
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
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target.isContentEditable) return;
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

if (labBoot) {
  const skipButton = labBoot.querySelector("#boot-skip");
  const message = labBoot.querySelector("#boot-message");
  const percent = labBoot.querySelector("#boot-percent");
  const fill = labBoot.querySelector("#boot-fill");
  const backgroundContent = [...document.querySelectorAll("body > :not(#lab-boot)")];
  const messages = [
    "Calibrating the observation window",
    "Mapping research pathways",
    "Checking assumptions",
    "Interface ready / questions unresolved"
  ];
  let progress = 0;
  let progressTimer;
  let closeTimer;

  const closeBoot = () => {
    clearInterval(progressTimer);
    clearTimeout(closeTimer);
    labBoot.classList.remove("is-active");
    labBoot.setAttribute("aria-hidden", "true");
    labBoot.inert = true;
    backgroundContent.forEach((element) => { element.inert = false; });
    if (labBoot.contains(document.activeElement)) {
      document.querySelector(".hero .text-link")?.focus({ preventScroll: true });
    }
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) {
    closeBoot();
  } else {
    backgroundContent.forEach((element) => { element.inert = true; });
    labBoot.inert = false;
    labBoot.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => {
      labBoot.classList.add("is-active");
      skipButton?.focus({ preventScroll: true });
    });
    progressTimer = setInterval(() => {
      progress = Math.min(progress + 8, 100);
      if (fill) fill.style.width = `${progress}%`;
      if (percent) percent.textContent = `${String(progress).padStart(2, "0")}%`;
      if (message) message.textContent = messages[Math.min(Math.floor(progress / 30), messages.length - 1)];
    }, 90);
    closeTimer = setTimeout(closeBoot, 1350);
    skipButton?.addEventListener("click", closeBoot);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && labBoot.classList.contains("is-active")) closeBoot();
    });
  }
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

const signalMap = document.querySelector(".signal-map");
const signalButtons = [...document.querySelectorAll(".signal-node")];
const signalIndex = document.querySelector("#signal-index");
const signalTitle = document.querySelector("#signal-title");
const signalCopy = document.querySelector("#signal-copy");
const signalLink = document.querySelector("#signal-link");
const signalDetails = {
  cloud: {
    number: "01",
    status: "CURRENT PROJECT",
    title: "Cloud security",
    copy: "The active RQL project lens: explore cloud architecture, security telemetry, detection hypotheses, and resilience. No connected cloud data is shown here.",
    link: "Inspect Quantum Shield",
    href: "#projects",
    project: "quantum-shield"
  },
  quantum: {
    number: "02",
    status: "TECHNOLOGY WATCH",
    title: "Quantum computing",
    copy: "Follow computing architectures and technical milestones that may change future security assumptions. Trajectories are not predictions.",
    link: "View the quantum signal",
    href: "#watch",
    tab: "watch-tab-quantum"
  },
  ai: {
    number: "03",
    status: "RESEARCH AREA",
    title: "AI systems",
    copy: "Examine measurable uses for AI in security analysis, alongside explainability, reliability, and failure modes that need testing.",
    link: "Open AI research questions",
    href: "#notebook",
    tab: "notebook-tab-ai"
  },
  pqc: {
    number: "04",
    status: "SEPARATE RESEARCH PROJECT",
    title: "Post-quantum cryptography",
    copy: "Quantum Forge’s PQC Sentinel is a distinct research direction around cryptographic agility and migration questions—not a completed product.",
    link: "Inspect Quantum Forge",
    href: "#projects",
    project: "quantum-forge"
  },
  cyber: {
    number: "05",
    status: "RESEARCH AREA",
    title: "Cyber defense",
    copy: "Study the path from security signal to defensible detection hypothesis. Begin with threat models and test criteria, not an assumed result.",
    link: "Explore threat research",
    href: "#research",
    filter: "cybersecurity"
  },
  multicloud: {
    number: "06",
    status: "TECHNOLOGY WATCH",
    title: "Multi-cloud",
    copy: "Compare identity, telemetry, and policy assumptions across cloud environments. A unified view can help—or hide the seams.",
    link: "View cloud signals",
    href: "#watch",
    tab: "watch-tab-cloud"
  },
  autonomous: {
    number: "07",
    status: "TECHNOLOGY WATCH",
    title: "Autonomous security",
    copy: "Explore where workflows might be automated, how decisions can be bounded, and what should remain observable and reviewable.",
    link: "View autonomous-security signal",
    href: "#watch",
    tab: "watch-tab-autonomous"
  },
  emerging: {
    number: "08",
    status: "FUTURE RESEARCH LENS",
    title: "Advanced computing",
    copy: "Track emerging models of computation and separate demonstrated capability from plausible trajectory. The gap is where good questions live.",
    link: "Trace emerging technology",
    href: "#watch",
    tab: "watch-tab-advanced"
  }
};

function selectSignal(name) {
  const details = signalDetails[name];
  if (!details || !signalMap) return false;
  signalMap.dataset.activeSignal = name;
  signalButtons.forEach((button) => {
    const isSelected = button.dataset.signal === name;
    button.classList.toggle("is-active", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
  if (signalIndex) signalIndex.textContent = `SIGNAL / ${details.number} — ${details.status}`;
  if (signalTitle) signalTitle.textContent = details.title;
  if (signalCopy) signalCopy.textContent = details.copy;
  if (signalLink) {
    signalLink.textContent = "";
    signalLink.append(document.createTextNode(details.link));
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = " ↗";
    signalLink.append(arrow);
    signalLink.href = details.href;
    signalLink.dataset.targetTab = details.tab || "";
    signalLink.dataset.targetProject = details.project || "";
    signalLink.dataset.targetFilter = details.filter || "";
  }
  return true;
}

signalButtons.forEach((button) => {
  button.addEventListener("click", () => selectSignal(button.dataset.signal));
});
if (signalMap) selectSignal("cloud");

signalLink?.addEventListener("click", () => {
  const targetTab = signalLink.dataset.targetTab;
  if (targetTab) document.getElementById(targetTab)?.click();
  const targetProject = signalLink.dataset.targetProject;
  if (targetProject) {
    const project = document.querySelector(`[data-project="${targetProject}"]`);
    if (project instanceof HTMLDetailsElement) project.open = true;
  }
  const targetFilter = signalLink.dataset.targetFilter;
  if (targetFilter) document.querySelector(`.filter-button[data-filter="${targetFilter}"]`)?.click();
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

const consoleForm = document.querySelector("#console-form");
const consoleInput = document.querySelector("#console-input");
const consoleOutput = document.querySelector("#console-output");
let lastTypingTone = 0;

consoleInput?.addEventListener("input", () => {
  const now = performance.now();
  if (now - lastTypingTone < 65) return;
  lastTypingTone = now;
  playTone(960, 0, 0.025, 0.007, "triangle");
});

function runResearchPrompt(rawPrompt) {
  const prompt = rawPrompt.trim().toLowerCase().replace(/\s+/g, " ");
  if (!prompt || !consoleOutput) return;
  let response;

  if (prompt === "help") {
    response = "AVAILABLE / help · status · trace [cloud|quantum|pqc|ai|quantix] · open shield · open log · coffee";
  } else if (prompt === "status") {
    response = "INTERFACE / local and responsive\nRESEARCH / exploratory\nLIVE INFRASTRUCTURE TELEMETRY / not connected\nSYSTEM / observing (mostly the questions)";
  } else if (prompt === "coffee") {
    response = "COFFEE DEPENDENCY / under investigation\nPRELIMINARY RESULT / sample size remains suspiciously high";
  } else if (prompt === "open log" || prompt === "open lab log") {
    response = "RESEARCH LOG / opened\nNothing classified. The interesting questions are already public.";
    openLabLog("Congratulations. You found something you weren’t supposed to find. Fortunately, it’s just a research note: we have questions. Unfortunately, we also have more questions.");
  } else if (prompt === "open shield" || prompt === "open quantum shield") {
    const shield = document.querySelector(".project-card");
    if (shield) {
      shield.open = true;
      const architecture = shield.querySelector(".architecture-details");
      if (architecture) architecture.open = true;
      shield.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    response = "THREAD / Quantum Shield v0.1\nSCOPE / cloud-security R&D\nARCHITECTURE / conceptual research model";
  } else if (prompt.startsWith("trace ")) {
    const target = prompt.slice(6);
    const aliases = { "cloud security": "cloud", "cloud": "cloud", "quantum": "quantum", "pqc": "pqc", "post-quantum": "pqc", "ai": "ai", "quantix": "emerging", "quantix senesie": "emerging", "autonomous security": "autonomous", "multi-cloud": "multicloud" };
    const selected = aliases[target];
    if (selected && selectSignal(selected)) {
      response = `SIGNAL / ${signalDetails[selected].title}\nTHREAD / connected to ${signalDetails[selected].status.toLowerCase()}\nNEXT / follow the illuminated node`;
    } else {
      response = "NO MATCH / try trace cloud, quantum, pqc, ai, or quantix\nThe unknown remains available for future research.";
    }
  } else {
    response = `NO ROUTE / “${rawPrompt.trim().slice(0, 48)}”\nThis console is a small prompt interface, not a shell. Try help.`;
  }

  consoleOutput.textContent = `> ${prompt}\n${response}`;
}

consoleForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  runResearchPrompt(consoleInput?.value || "");
});

document.querySelectorAll("[data-command]").forEach((button) => {
  button.addEventListener("click", () => {
    const prompt = button.dataset.command || "";
    if (consoleInput) consoleInput.value = prompt;
    runResearchPrompt(prompt);
    consoleInput?.focus();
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
