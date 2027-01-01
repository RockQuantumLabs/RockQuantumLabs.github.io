const clock = document.querySelector("#clock");
const year = document.querySelector("#year");

function updateClock() {
  const now = new Date();
  clock.textContent = `${now.toISOString().slice(11, 19)} UTC`;
}

year.textContent = new Date().getFullYear();
updateClock();
setInterval(updateClock, 1000);
