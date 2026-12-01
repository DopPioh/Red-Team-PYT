const page = document.body.dataset.page;
let newsData = { stories: [], posts: [] };
let scheduleData = { calendar: [], sports: [] };
let feedCategory = "all";
let scheduleFilter = "all";

document.addEventListener("DOMContentLoaded", () => {
  if (page === "home") loadNews();
  if (page === "schedule") loadSchedule();
  if (page === "gallery") loadGallery();
  if (page === "about") loadMembers();
  initModalEvents();
});

async function loadData(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`โหลด ${path} ไม่สำเร็จ (${response.status})`);
  return response.json();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function showMessage(container, message) {
  if (container) container.innerHTML = `<p class="empty-state">${escapeHtml(message)}</p>`;
}

async function loadNews() {
  try {
    newsData = await loadData("data/news.json");
    renderStories();
    renderFeedFilters();
    renderFeed();
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#feed-list"), "โหลดข่าวประกาศไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function renderStories() {
  const container = document.querySelector("#stories-bar");
  if (!container) return;
  const stories = Array.isArray(newsData.stories) ? newsData.stories : [];
  if (!stories.length) {
    showMessage(container, "ยังไม่มีประกาศสำคัญ");
    return;
  }

  container.innerHTML = stories.map((story, index) => `
    <button class="story-button" type="button" data-story-index="${index}" aria-label="อ่านประกาศ ${escapeHtml(story.title)}">
      <span class="story-ring"><span class="story-icon"><i class="fa-solid ${escapeHtml(story.icon || "fa-bullhorn")}"></i></span></span>
      <span class="story-title">${escapeHtml(story.title)}</span>
    </button>
  `).join("");

  container.addEventListener("click", (event) => {
    const button = event.target.closest("[data-story-index]");
    if (!button) return;
    const story = stories[Number(button.dataset.storyIndex)];
    if (story) openDetailModal(story.title, story.detail);
  });
}

function renderFeedFilters() {
  const container = document.querySelector("#feed-filters");
  if (!container) return;
  const categories = [
    { key: "all", label: "ทั้งหมด" },
    { key: "rules", label: "กฎระเบียบ" },
    { key: "budget", label: "งบประมาณ & คะแนน" },
    { key: "schedule", label: "กิจกรรม" }
  ];

  container.innerHTML = categories.map((category) => `
    <button class="filter-button${feedCategory === category.key ? " active" : ""}" type="button"
      data-feed-filter="${category.key}" aria-pressed="${feedCategory === category.key}">
      ${category.label}
    </button>
  `).join("");

  container.querySelectorAll("[data-feed-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      feedCategory = button.dataset.feedFilter;
      renderFeedFilters();
      renderFeed();
    });
  });
}

function renderFeed() {
  const container = document.querySelector("#feed-list");
  if (!container) return;
  const posts = Array.isArray(newsData.posts) ? newsData.posts : [];
  const filtered = feedCategory === "all" ? posts : posts.filter((post) => post.category === feedCategory);

  if (!filtered.length) {
    showMessage(container, "ไม่พบข่าวในหมวดหมู่นี้");
    return;
  }

  container.innerHTML = filtered.map((post) => `
    <article class="feed-card">
      <div class="feed-meta">
        <div class="feed-author">
          <span class="author-mark" aria-hidden="true">RED</span>
          <div class="author-copy">
            <strong>${escapeHtml(post.author || "คณะสีแดง RED TEAM")}</strong>
            <time>${escapeHtml(post.date || "")}</time>
          </div>
        </div>
        <span class="feed-tag">${escapeHtml(post.tag || "ประกาศ")}</span>
      </div>
      <h3>${escapeHtml(post.title || "ประกาศ")}</h3>
      <p>${escapeHtml(post.content || "")}</p>
    </article>
  `).join("");
}

async function loadSchedule() {
  try {
    scheduleData = await loadData("data/schedule.json");
    renderSchedule();
    const filters = document.querySelector(".schedule-filters");
    filters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-schedule-filter]");
      if (!button) return;
      scheduleFilter = button.dataset.scheduleFilter;
      filters.querySelectorAll("[data-schedule-filter]").forEach((filterButton) => {
        const isActive = filterButton === button;
        filterButton.classList.toggle("active", isActive);
        filterButton.setAttribute("aria-pressed", String(isActive));
      });
      renderSchedule();
    });
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#schedule-content"), "โหลดกำหนดการไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function renderSchedule() {
  const container = document.querySelector("#schedule-content");
  if (!container) return;
  const groups = [];
  const calendar = Array.isArray(scheduleData.calendar) ? scheduleData.calendar : [];
  const sports = Array.isArray(scheduleData.sports) ? scheduleData.sports : [];

  if (scheduleFilter !== "sports" && calendar.length) {
    groups.push(`
      <section class="schedule-group">
        <h2>กิจกรรมและวันซ้อม · ธันวาคม 2569</h2>
        ${calendar.map((item) => `
          <article class="schedule-card">
            <div class="schedule-card-header"><span><i class="fa-regular fa-calendar"></i> ${escapeHtml(item.date)}</span><span>${escapeHtml(item.note)}</span></div>
            <h3>${escapeHtml(item.event)}</h3>
          </article>
        `).join("")}
      </section>
    `);
  }

  if (scheduleFilter !== "calendar" && sports.length) {
    groups.push(`
      <section class="schedule-group">
        <h2>ตารางการแข่งขันกีฬา · Sport Day 2026</h2>
        ${sports.map((group) => `
          <article class="schedule-card">
            <h3><i class="fa-solid fa-trophy"></i> ${escapeHtml(group.sport)}</h3>
            <div class="match-list">
              ${(Array.isArray(group.matches) ? group.matches : []).map((match) => `
                <div class="match-card">
                  <div class="match-meta"><span>${escapeHtml(match.date)} · ${escapeHtml(match.time)}</span><span>${escapeHtml(match.court)}</span></div>
                  <p>${escapeHtml(match.pair)}</p>
                  <small>ผลการแข่งขัน: ${escapeHtml(match.result)}</small>
                </div>
              `).join("")}
            </div>
          </article>
        `).join("")}
      </section>
    `);
  }

  container.innerHTML = groups.length ? groups.join("") : '<p class="empty-state">ยังไม่มีข้อมูลกำหนดการในหมวดนี้</p>';
}

async function loadGallery() {
  try {
    const items = await loadData("data/gallery.json");
    renderGallery(Array.isArray(items) ? items : []);
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#gallery-grid"), "โหลดแกลเลอรีไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function renderGallery(items) {
  const grid = document.querySelector("#gallery-grid");
  if (!grid) return;
  if (!items.length) {
    showMessage(grid, "ยังไม่มีภาพในแกลเลอรี เพิ่มรายการภาพได้ใน data/gallery.json");
    return;
  }

  grid.innerHTML = items.map((item, index) => `
    <button class="gallery-card" type="button" data-gallery-index="${index}" aria-label="เปิดภาพ ${escapeHtml(item.caption)}">
      <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.caption)}" loading="lazy">
      <span class="gallery-caption">${escapeHtml(item.caption)}</span>
    </button>
  `).join("");

  grid.querySelectorAll("img").forEach((image) => {
    image.addEventListener("error", () => image.closest(".gallery-card").classList.add("is-missing"), { once: true });
  });

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-gallery-index]");
    if (!button || button.classList.contains("is-missing")) return;
    const item = items[Number(button.dataset.galleryIndex)];
    const image = button.querySelector("img");
    if (item && image && image.complete && image.naturalWidth > 0) openImageModal(item.src, item.caption);
  });
}

async function loadMembers() {
  try {
    renderMembers(await loadData("data/members.json"));
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#student-members"), "โหลดข้อมูลทีมงานไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function renderMembers(data) {
  const renderList = (members, labelField) => {
    if (!Array.isArray(members) || !members.length) return '<p class="empty-state">ยังไม่มีข้อมูล</p>';
    return members.map((member) => `
      <article class="member-card">
        <div class="member-info">
          <span class="member-mark" aria-hidden="true">${escapeHtml((member.name || "R").charAt(0))}</span>
          <div class="member-copy"><strong>${escapeHtml(member.name)}</strong><span>${escapeHtml(member.role)}</span></div>
        </div>
        <span class="member-label">${escapeHtml(member[labelField] || "คณะสีแดง")}</span>
      </article>
    `).join("");
  };

  document.querySelector("#student-members").innerHTML = renderList(data.students, "room");
  document.querySelector("#advisor-members").innerHTML = renderList(data.advisors, "department");
}

function initModalEvents() {
  document.querySelectorAll("[data-close-modal]").forEach((element) => {
    element.addEventListener("click", closeDetailModal);
  });
  document.querySelectorAll("[data-close-image]").forEach((element) => {
    element.addEventListener("click", closeImageModal);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeDetailModal();
      closeImageModal();
    }
  });
}

function openDetailModal(title, detail) {
  document.querySelector("#modal-title").textContent = title || "ประกาศ";
  document.querySelector("#modal-body").textContent = detail || "";
  document.querySelector("#detail-modal").hidden = false;
}

function closeDetailModal() {
  const modal = document.querySelector("#detail-modal");
  if (modal) modal.hidden = true;
}

function openImageModal(src, caption) {
  const image = document.querySelector("#full-image");
  image.src = src;
  image.alt = caption || "";
  document.querySelector("#full-image-caption").textContent = caption || "";
  document.querySelector("#image-modal").hidden = false;
}

function closeImageModal() {
  const modal = document.querySelector("#image-modal");
  if (modal) modal.hidden = true;
}
