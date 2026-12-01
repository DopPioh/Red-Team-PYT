const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".tab-panel");

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`ไม่สามารถโหลด ${path}`);
  }
  return response.json();
}

function showStatus(container, message) {
  container.innerHTML = `<p class="status-message">${message}</p>`;
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

async function renderNews() {
  const container = document.querySelector("#news-list");

  try {
    const news = await loadJson("data/news.json");
    if (!Array.isArray(news) || news.length === 0) {
      showStatus(container, "ยังไม่มีข่าวประกาศ");
      return;
    }

    container.innerHTML = news.map((item) => `
      <article class="news-item">
        <time class="news-date" datetime="${escapeHtml(item.date || "")}">
          ${escapeHtml(item.date || "-")}
        </time>
        <div>
          <h2>${escapeHtml(item.title || "ไม่มีหัวข้อ")}</h2>
          <p>${escapeHtml(item.description || "")}</p>
        </div>
      </article>
    `).join("");
  } catch (error) {
    showStatus(container, "ไม่สามารถโหลดข่าวประกาศได้");
    console.error(error);
  }
}

async function renderSchedule() {
  const container = document.querySelector("#schedule-list");

  try {
    const schedule = await loadJson("data/schedule.json");
    if (!Array.isArray(schedule) || schedule.length === 0) {
      showStatus(container, "ยังไม่มีกำหนดการ");
      return;
    }

    container.innerHTML = schedule.map((item) => `
      <article class="schedule-item">
        <time class="schedule-date" datetime="${escapeHtml(item.date || "")}">
          ${escapeHtml(item.date || "-")}
        </time>
        <div>
          <h2>${escapeHtml(item.title || "ไม่ระบุกิจกรรม")}</h2>
          <p>${escapeHtml(item.time ? `เวลา ${item.time}` : "")}${item.time && item.location ? " • " : ""}${escapeHtml(item.location || "")}</p>
        </div>
      </article>
    `).join("");
  } catch (error) {
    showStatus(container, "ไม่สามารถโหลดกำหนดการได้");
    console.error(error);
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((item) => {
      const isActive = item === tab;
      item.classList.toggle("active", isActive);
      item.setAttribute("aria-selected", String(isActive));
    });

    panels.forEach((panel) => {
      const isActive = panel.id === `${tab.dataset.tab}-panel`;
      panel.classList.toggle("active", isActive);
      panel.hidden = !isActive;
    });
  });

  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();

    const tabIndex = [...tabs].indexOf(tab);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    tabs[(tabIndex + direction + tabs.length) % tabs.length].click();
  });
});

document.querySelector("#year").textContent = new Date().getFullYear();
renderNews();
renderSchedule();
