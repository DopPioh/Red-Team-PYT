const page = document.body.dataset.page;
let newsData = { stories: [], posts: [] };
let socialPosts = [];
let scheduleData = { calendar: [], sports: [] };
let feedCategory = "all";
let scheduleFilter = "all";
let scheduleSportCategory = "";
let selectedCalendarDay = null;
let galleryCategory = "ทั้งหมด";
let gallerySearch = "";
let galleryAlbumId = null;

document.addEventListener("DOMContentLoaded", () => {
  if (page === "home") loadNews();
  if (page === "schedule") loadSchedule();
  if (page === "statistics") loadScores();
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

async function loadScores() {
  try {
    const [data, schedule, statusData] = await Promise.all([
      loadData("data/scores.json"),
      loadData("data/schedule.json"),
      loadData("data/score_statuses.json")
    ]);
    data.events = getScoreEvents(data, schedule);
    const dayStatuses = getScoreDayStatuses(schedule, statusData);
    renderScoreboard(data, dayStatuses);
    initScoreDayDialog(dayStatuses, data.colors);
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#score-summary"), "โหลดคะแนนรวมไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function getScoreEvents(data, schedule) {
  const colors = Array.isArray(data.colors) ? data.colors : [];
  const events = Array.isArray(data.events) ? data.events : [];
  const sports = Array.isArray(schedule.sports) ? schedule.sports : [];
  const colorIds = new Set(colors.map((color) => color.id));
  const eventIds = new Set(events.map((event) => event.id));
  const sportsByEvent = new Map();

  sports.forEach((sport) => {
    if (!sport.eventId || !eventIds.has(sport.eventId)) {
      throw new Error(`ไม่พบ eventId ที่ถูกต้องสำหรับกีฬา "${sport.sport}"`);
    }
    if (sportsByEvent.has(sport.eventId)) {
      throw new Error(`พบ eventId ซ้ำในกำหนดการ: ${sport.eventId}`);
    }
    sportsByEvent.set(sport.eventId, sport);
  });

  return events.map((event) => {
    const scores = Object.fromEntries(colors.map((color) => [color.id, 0]));
    const sport = sportsByEvent.get(event.id);
    let recordedMatches = 0;

    (sport && Array.isArray(sport.matches) ? sport.matches : []).forEach((match) => {
      if (match.winnerTeamId === null || match.winnerTeamId === undefined) return;
      if (!colorIds.has(match.winnerTeamId)) {
        throw new Error(`รหัสสีผู้ชนะไม่ถูกต้องในกีฬา "${sport.sport}": ${match.winnerTeamId}`);
      }
      scores[match.winnerTeamId] += 1;
      recordedMatches += 1;
    });

    return { ...event, scores, recordedMatches };
  });
}

function getScoreDayStatuses(schedule, statusData) {
  const configuredStatuses = statusData.statuses;
  if (!configuredStatuses || typeof configuredStatuses !== "object" || Array.isArray(configuredStatuses)) {
    throw new Error("ข้อมูลสถานะสรุปผลรายวันไม่ถูกต้อง");
  }

  const days = new Map();
  (Array.isArray(schedule.sports) ? schedule.sports : []).forEach((sport) => {
    (Array.isArray(sport.matches) ? sport.matches : []).forEach((match) => {
      if (!match.date) throw new Error(`ไม่พบวันที่แข่งขันในกีฬา "${sport.sport}"`);
      const day = days.get(match.date) || {
        date: match.date,
        totalMatches: 0,
        recordedMatches: 0,
        matches: []
      };
      day.totalMatches += 1;
      const hasWinner = match.winnerTeamId !== null && match.winnerTeamId !== undefined;
      if (hasWinner) {
        day.recordedMatches += 1;
      }
      day.matches.push({
        sport: sport.sport,
        winnerTeamId: hasWinner ? match.winnerTeamId : null
      });
      days.set(match.date, day);
    });
  });

  Object.keys(configuredStatuses).forEach((date) => {
    if (!days.has(date)) throw new Error(`ไม่พบวันที่ ${date} ในกำหนดการแข่งขัน`);
  });

  return [...days.values()].map((day) => {
    if (!Object.prototype.hasOwnProperty.call(configuredStatuses, day.date)) {
      throw new Error(`ยังไม่ได้กำหนดสถานะสรุปผลสำหรับวันที่ ${day.date}`);
    }
    const status = configuredStatuses[day.date];
    if (status !== "in_progress" && status !== "finalized") {
      throw new Error(`สถานะสรุปผลไม่ถูกต้องสำหรับวันที่ ${day.date}: ${status}`);
    }
    return { ...day, status };
  }).sort((left, right) => {
    const leftDate = parseThaiDate(left.date);
    const rightDate = parseThaiDate(right.date);
    if (!leftDate || !rightDate) return left.date.localeCompare(right.date, "th");
    return leftDate.year - rightDate.year ||
      leftDate.monthIndex - rightDate.monthIndex ||
      leftDate.startDay - rightDate.startDay;
  });
}

function renderScoreDayStatuses(container, days) {
  const labels = {
    in_progress: "กำลังสรุปผล",
    finalized: "สรุปผลเสร็จสิ้นแล้ว"
  };
  const icons = {
    in_progress: "fa-solid fa-clock",
    finalized: "fa-solid fa-circle-check"
  };

  container.innerHTML = `
    <div class="score-day-status-heading">
      <div><p class="eyebrow">DAILY SCORE STATUS</p><h2>สถานะสรุปคะแนนรายวัน</h2></div>
      <span>กำหนดสถานะแยกตามวันแข่งขัน</span>
    </div>
    <div class="score-day-status-grid">
      ${days.map((day) => {
        return `
        <button class="score-day-status-card" type="button" data-score-day="${escapeHtml(day.date)}" aria-haspopup="dialog">
            <span class="score-day-status-meta">
              <span class="score-day-status-date">${escapeHtml(day.date)}</span>
              <span class="score-status-badge score-status-badge--${day.status}">
                <i class="${icons[day.status]}" aria-hidden="true"></i> ${labels[day.status]}
              </span>
            </span>
            <span class="score-day-status-count">บันทึกผลแล้ว ${day.recordedMatches} / ${day.totalMatches} แมตช์</span>
            <span class="score-day-status-hint">กดเพื่อดูตารางคะแนนรายวัน</span>
        </button>
      `;
      }).join("") || '<p class="empty-state">ยังไม่มีวันแข่งขัน</p>'}
    </div>
  `;
}

function initScoreDayDialog(days, colors) {
  const statusContainer = document.querySelector("#score-day-status");
  const dialog = document.querySelector("#score-day-dialog");
  if (!statusContainer || !dialog) return;

  statusContainer.addEventListener("click", (event) => {
    const button = event.target.closest("[data-score-day]");
    if (!button) return;
    const day = days.find((item) => item.date === button.dataset.scoreDay);
    if (!day) throw new Error(`ไม่พบข้อมูลผลการแข่งขันของวันที่ ${button.dataset.scoreDay}`);
    renderScoreDayDialog(dialog, day, colors);
    dialog.showModal();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialog.open) {
      event.preventDefault();
      dialog.close();
    }
  });
}

function renderScoreDayDialog(dialog, day, colors) {
  const statusLabels = {
    in_progress: "กำลังสรุปผล",
    finalized: "สรุปผลเสร็จสิ้นแล้ว"
  };
  dialog.querySelector("#score-day-dialog-title").textContent = day.date;
  dialog.querySelector("#score-day-dialog-meta").textContent =
    `${statusLabels[day.status]} · บันทึกผลแล้ว ${day.recordedMatches} / ${day.totalMatches} แมตช์`;

  const sportRows = new Map();
  day.matches.forEach((match) => {
    const row = sportRows.get(match.sport) || {
      name: match.sport,
      scores: Object.fromEntries(colors.map((color) => [color.id, 0]))
    };
    if (match.winnerTeamId) row.scores[match.winnerTeamId] += 1;
    sportRows.set(match.sport, row);
  });

  dialog.querySelector("#score-day-dialog-table").innerHTML = `
    <div class="score-table-wrap score-day-dialog-table-wrap">
      <table class="score-table">
        <caption>ผลการแข่งขันแยกตามรายการ</caption>
        <thead>
          <tr>
            <th scope="col">รายการแข่งขัน</th>
            ${colors.map((color) => `<th class="score-column--${escapeHtml(color.id)}" scope="col">${escapeHtml(color.name)}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${[...sportRows.values()].map((row) => `
            <tr>
              <th scope="row">${escapeHtml(row.name)}</th>
              ${colors.map((color) => `<td>${row.scores[color.id].toLocaleString("th-TH")}</td>`).join("")}
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderScoreboard(data, dayStatuses) {
  const summary = document.querySelector("#score-summary");
  const statusContainer = document.querySelector("#score-day-status");
  const radarContainer = document.querySelector("#radar-chart");
  const tableHead = document.querySelector("#score-table-head");
  const tableBody = document.querySelector("#score-table-body");
  if (!summary || !statusContainer || !radarContainer || !tableHead || !tableBody) return;

  const colors = Array.isArray(data.colors) ? data.colors : [];
  const events = Array.isArray(data.events) ? data.events : [];
  if (!colors.length || !events.length) {
    showMessage(summary, "ยังไม่มีข้อมูลคะแนน");
    return;
  }

  const totals = colors.map((color) => {
    const points = events.reduce((total, event) => total + event.scores[color.id], 0);
    return { ...color, points };
  });
  const highestScore = Math.max(0, ...totals.map((color) => color.points));
  const recordedEvents = events.filter((event) => event.recordedMatches > 0).length;

  summary.innerHTML = `
    <div class="score-summary-heading">
      <div><p class="eyebrow">OVERALL STANDINGS</p><h2>อันดับคะแนนสะสม</h2></div>
      <span>${recordedEvents} / ${events.length} กีฬาที่มีผลการแข่งขัน</span>
    </div>
    <div class="score-team-grid">
      ${totals.map((color) => {
        const rank = highestScore > 0 && color.points === highestScore ? "leader" : "";
        return `
          <article class="score-team-card score-team-card--${escapeHtml(color.id)} ${rank}">
            <span class="score-team-name">${escapeHtml(color.name)}</span>
            <strong>${color.points.toLocaleString("th-TH")}</strong>
            <span class="score-team-unit">คะแนนจากแมตช์ที่ชนะ</span>
          </article>
        `;
      }).join("")}
    </div>
  `;
  renderScoreDayStatuses(statusContainer, dayStatuses);
  renderRadarChart(radarContainer, colors, events, totals);

  tableHead.innerHTML = `
    <tr>
      <th scope="col">รายการแข่งขัน</th>
      ${colors.map((color) => `<th class="score-column--${escapeHtml(color.id)}" scope="col">${escapeHtml(color.name)}</th>`).join("")}
    </tr>
  `;
  tableBody.innerHTML = events.map((event) => `
    <tr>
      <th scope="row">${escapeHtml(event.name)}</th>
      ${colors.map((color) => `<td>${event.scores[color.id].toLocaleString("th-TH")}</td>`).join("")}
    </tr>
  `).join("");
}

function renderRadarChart(container, colors, events, totals) {
  const radarEventIds = [
    "takraw-men",
    "takraw-women",
    "volleyball-men",
    "volleyball-women",
    "petanque-men",
    "petanque-women",
    "petanque-mixed",
    "basketball"
  ];
  const radarEvents = radarEventIds
    .map((id) => events.find((event) => event.id === id))
    .filter(Boolean);

  if (!radarEvents.length) {
    showMessage(container, "ยังไม่มีข้อมูลสำหรับกราฟเรดาร์");
    return;
  }

  const width = 540;
  const height = 460;
  const centerX = 270;
  const centerY = 226;
  const radius = 126;
  const labelRadius = 168;
  const maxScore = 3;
  const zeroScoreScale = 0.25;
  const angleFor = (index) => -Math.PI / 2 + (Math.PI * 2 * index) / radarEvents.length;
  const pointFor = (index, value, pointRadius) => {
    const scale = zeroScoreScale + (1 - zeroScoreScale) * value / maxScore;
    return {
      x: centerX + Math.cos(angleFor(index)) * pointRadius * scale,
      y: centerY + Math.sin(angleFor(index)) * pointRadius * scale
    };
  };
  const axisPoint = (index, pointRadius) => ({
    x: centerX + Math.cos(angleFor(index)) * pointRadius,
    y: centerY + Math.sin(angleFor(index)) * pointRadius
  });
  const grid = `
    <circle class="radar-outer-ring" cx="${centerX}" cy="${centerY}" r="${labelRadius + 5}"></circle>
    ${[0.25, 0.5, 0.75, 1].map((scale) => {
    const points = radarEvents.map((_, index) => {
      const point = axisPoint(index, radius * scale);
      return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }).join(" ");
    return `<polygon class="radar-grid-ring" points="${points}"></polygon>`;
    }).join("")}
  `;
  const axes = radarEvents.map((event, index) => {
    const point = axisPoint(index, radius);
    const label = axisPoint(index, labelRadius);
    const anchor = Math.abs(label.x - centerX) < 20
      ? "middle"
      : label.x > centerX ? "start" : "end";
    const splitLabel = event.name.match(/^(.*?)(ชาย|หญิง|ผสม)$/);
    const labelMarkup = splitLabel
      ? `${escapeHtml(splitLabel[1])}<tspan x="${label.x.toFixed(2)}" dy="1.1em">${escapeHtml(splitLabel[2])}</tspan>`
      : escapeHtml(event.name);
    return `
      <line class="radar-axis" x1="${centerX}" y1="${centerY}" x2="${point.x.toFixed(2)}" y2="${point.y.toFixed(2)}"></line>
      <text class="radar-axis-label" x="${label.x.toFixed(2)}" y="${label.y.toFixed(2)}" text-anchor="${anchor}">
        ${labelMarkup}
      </text>
    `;
  }).join("");
  const teamCharts = colors.map((color) => {
    const colorClass = `radar-team--${escapeHtml(color.id)}`;
    const values = radarEvents.map((event) => {
      return event.scores[color.id];
    });
    const knownPoints = values.map((value, index) => pointFor(index, value, radius));
    const runs = [];
    let currentRun = [];
    knownPoints.forEach((point, index) => {
      if (point) {
        currentRun.push({ index, point });
      } else if (currentRun.length) {
        runs.push(currentRun);
        currentRun = [];
      }
    });
    if (currentRun.length) runs.push(currentRun);
    if (runs.length > 1 && knownPoints[0] && knownPoints[knownPoints.length - 1]) {
      runs[0] = [...runs[runs.length - 1], ...runs[0]];
      runs.pop();
    }

    const areas = runs.filter((run) => run.length > 2).map((run) => `
      <polygon class="radar-team-area ${colorClass}"
        points="${run.map(({ point }) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ")}"></polygon>
    `).join("");
    const lines = knownPoints.map((point, index) => {
      const nextIndex = (index + 1) % knownPoints.length;
      const nextPoint = knownPoints[nextIndex];
      if (!point || !nextPoint) return "";
      return `<line class="radar-team-line ${colorClass}" x1="${point.x.toFixed(2)}" y1="${point.y.toFixed(2)}" x2="${nextPoint.x.toFixed(2)}" y2="${nextPoint.y.toFixed(2)}"></line>`;
    }).join("");
    const markers = knownPoints.map((point) => point
      ? `<circle class="radar-team-marker ${colorClass}" cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="4"></circle>`
      : "").join("");
    const score = totals.find((item) => item.id === color.id);
    const recorded = radarEvents.filter((event) => event.recordedMatches > 0).length;
    const chartTitleId = `radar-title-${escapeHtml(color.id)}`;
    const chartDescriptionId = `radar-description-${escapeHtml(color.id)}`;

    return `
      <article class="radar-team-card ${colorClass}">
        <header class="radar-team-heading">
          <h3>${escapeHtml(color.name)}</h3>
          <span>${recorded} / ${radarEvents.length} กีฬามีผล</span>
        </header>
        <svg class="radar-team-chart" viewBox="0 0 ${width} ${height}" role="img"
          aria-labelledby="${chartTitleId} ${chartDescriptionId}">
          <title id="${chartTitleId}">สถานะคะแนนของ${escapeHtml(color.name)}</title>
          <desc id="${chartDescriptionId}">กราฟเรดาร์ 8 รายการ นับ 1 คะแนนต่อแมตช์ที่ชนะ และแมตช์ที่ยังไม่มีผลนับเป็น 0 คะแนน</desc>
          ${grid}
          ${axes}
          ${areas}
          ${lines}
          ${markers}
        </svg>
        <p class="radar-team-total">คะแนนรวม <strong>${score ? score.points.toLocaleString("th-TH") : "0"}</strong></p>
      </article>
    `;
  }).join("");

  container.innerHTML = `
    <div class="radar-heading">
      <div><p class="eyebrow">SPORTS COMPARISON</p><h2>กราฟเรดาร์ 8 รายการ</h2></div>
    </div>
    <p class="radar-note">ชนะ 1 คะแนนต่อแมตช์ · แมตช์ที่ยังไม่มีผลนับเป็น 0</p>
    <div class="radar-team-grid">${teamCharts}</div>
  `;
}

async function loadNews() {
  try {
    const [loadedNews, loadedSocialPosts] = await Promise.all([
      loadData("data/news.json"),
      SocialEmbeds.loadPosts()
    ]);
    newsData = loadedNews;
    socialPosts = loadedSocialPosts;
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
    { key: "schedule", label: "กิจกรรม" },
    { key: "announcement", label: "ประกาศ" }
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
  const posts = [
    ...socialPosts,
    ...(Array.isArray(newsData.posts) ? newsData.posts : [])
  ];
  const filtered = feedCategory === "all" ? posts : posts.filter((post) => post.category === feedCategory);

  if (!filtered.length) {
    showMessage(container, "ไม่พบข่าวในหมวดหมู่นี้");
    return;
  }

  container.innerHTML = filtered.map((post) => {
    const avatar = post.avatar
      ? `<img src="${escapeHtml(post.avatar)}" alt="" loading="lazy">`
      : "RED";
    const media = post.image
      ? `<img class="feed-image" src="${escapeHtml(post.image)}" alt="${escapeHtml(post.imageAlt || post.title || "ภาพประกอบโพสต์")}" loading="lazy">`
      : post.platform
        ? SocialEmbeds.render(post)
        : "";

    return `
      <article class="feed-card">
        <div class="feed-meta">
          <div class="feed-author">
            <span class="author-mark" aria-hidden="true">${avatar}</span>
            <div class="author-copy">
              <strong>${escapeHtml(post.author || "คณะสีแดง RED TEAM")}</strong>
              <time>${escapeHtml(post.date || "")}</time>
            </div>
          </div>
          <span class="feed-tag">${escapeHtml(post.tag || "ประกาศ")}</span>
        </div>
        ${media}
        <div class="feed-copy">
          ${post.title ? `<h3>${escapeHtml(post.title)}</h3>` : ""}
          <p>${escapeHtml(post.content || "")}</p>
        </div>
      </article>
    `;
  }).join("");
}

async function loadSchedule() {
  try {
    scheduleData = await loadData("data/schedule.json");
    const firstEventDate = (scheduleData.calendar || [])
      .map((item) => parseThaiDate(item.date))
      .find(Boolean);
    if (firstEventDate) selectedCalendarDay = firstEventDate.startDay;
    renderScheduleFilters();
    renderSchedule();
    const filters = document.querySelector(".schedule-filters");
    filters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-schedule-filter]");
      if (!button) return;
      scheduleFilter = button.dataset.scheduleFilter;
      scheduleSportCategory = button.dataset.sportCategory || "";
      renderScheduleFilters();
      renderSchedule();
    });

    document.querySelector("#schedule-content").addEventListener("click", (event) => {
      const sportCategoryButton = event.target.closest("[data-sport-category]");
      if (sportCategoryButton) {
        scheduleFilter = "sport";
        scheduleSportCategory = sportCategoryButton.dataset.sportCategory;
        renderScheduleFilters();
        renderSchedule();
        document.querySelector(".sports-section-header h2")?.focus();
        return;
      }

      const backButton = event.target.closest("[data-schedule-back]");
      if (backButton) {
        scheduleFilter = "all";
        scheduleSportCategory = "";
        renderScheduleFilters();
        renderSchedule();
        document.querySelector(".sports-section-header h2")?.focus();
        return;
      }

      const dayButton = event.target.closest("[data-calendar-day]");
      if (!dayButton) return;
      selectedCalendarDay = Number(dayButton.dataset.calendarDay);
      renderSchedule();
      const selectedButton = document.querySelector(`[data-calendar-day="${selectedCalendarDay}"]`);
      if (selectedButton) selectedButton.focus();
    });
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#schedule-content"), "โหลดกำหนดการไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function getSportCategory(sport) {
  const name = String(sport || "").trim();
  return name.replace(/\s*\([^)]*\)\s*$/, "").trim() || name;
}

function renderScheduleFilters() {
  const container = document.querySelector(".schedule-filters");
  if (!container) return;
  const sports = Array.isArray(scheduleData.sports) ? scheduleData.sports : [];
  const categories = [...new Set(sports.map((group) => getSportCategory(group.sport)).filter(Boolean))];
  const filters = [
    { key: "all", label: "ทั้งหมด" },
    { key: "calendar", label: "ปฏิทินกิจกรรม" },
    ...categories.map((category) => ({ key: "sport", label: category, category }))
  ];

  container.innerHTML = filters.map((filter) => {
    const active = scheduleFilter === filter.key &&
      (filter.key !== "sport" || scheduleSportCategory === filter.category);
    return `
      <button class="filter-button${active ? " active" : ""}" type="button"
        data-schedule-filter="${filter.key}"${filter.category ? ` data-sport-category="${escapeHtml(filter.category)}"` : ""}
        aria-pressed="${active}">
        ${escapeHtml(filter.label)}
      </button>
    `;
  }).join("");
}

function renderSchedule() {
  const container = document.querySelector("#schedule-content");
  if (!container) return;
  const groups = [];
  const calendar = Array.isArray(scheduleData.calendar) ? scheduleData.calendar : [];
  const sports = Array.isArray(scheduleData.sports) ? scheduleData.sports : [];
  const sportsByCategory = new Map();
  sports.forEach((group) => {
    const category = getSportCategory(group.sport);
    if (!sportsByCategory.has(category)) sportsByCategory.set(category, []);
    sportsByCategory.get(category).push(group);
  });
  const categoryGroups = [...sportsByCategory.entries()];
  const filteredSports = scheduleFilter === "sport"
    ? sportsByCategory.get(scheduleSportCategory) || []
    : sports;

  if (scheduleFilter !== "sport" && calendar.length) {
    groups.push(renderCalendar(calendar));
  }

  if (scheduleFilter !== "calendar" && sports.length) {
    const isCategorySelected = scheduleFilter === "sport";
    const selectedCategory = isCategorySelected ? scheduleSportCategory : "";
    const matchCount = (sportGroups) => sportGroups.reduce(
      (total, group) => total + (Array.isArray(group.matches) ? group.matches.length : 0),
      0
    );
    groups.push(`
      <section class="sports-section">
        <header class="sports-section-header">
          <div>
            <p class="eyebrow">SPORT DAY 2026</p>
            <h2 tabindex="-1">${isCategorySelected ? `ตารางแข่งขัน${escapeHtml(selectedCategory)}` : "เลือกหมวดหมู่กีฬา"}</h2>
          </div>
          ${isCategorySelected
            ? '<button class="sport-back-button" type="button" data-schedule-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> เลือกกีฬาอื่น</button>'
            : `<span>${categoryGroups.length} หมวดหมู่กีฬา</span>`}
        </header>
        <div class="sport-grid">
        ${isCategorySelected
          ? filteredSports.map((group) => `
            <article class="sport-card">
              <h3><i class="fa-solid fa-trophy" aria-hidden="true"></i> ${escapeHtml(group.sport)}</h3>
              <div class="match-list">
                ${(Array.isArray(group.matches) ? group.matches : []).map((match) => {
                  const result = getMatchResultText(match);
                  return `
                    <div class="match-card">
                      <div class="match-meta"><span>${escapeHtml(match.date)} · ${escapeHtml(match.time)}</span><span>${escapeHtml(match.court)}</span></div>
                      <p>${escapeHtml(match.pair)}</p>
                      <small class="match-result${isRedWinner(result) ? " red-winner" : ""}">ผลการแข่งขัน: ${escapeHtml(result)}</small>
                    </div>
                  `;
                }).join("") || '<p class="calendar-empty">ยังไม่มีรายการแข่งขัน</p>'}
              </div>
            </article>
          `).join("")
          : categoryGroups.map(([category, sportGroups]) => `
            <button class="sport-category-card" type="button" data-sport-category="${escapeHtml(category)}"
              aria-label="ดูตารางแข่งขัน${escapeHtml(category)}">
              <span class="sport-category-icon"><i class="fa-solid fa-trophy" aria-hidden="true"></i></span>
              <span class="sport-category-copy">
                <strong>${escapeHtml(category)}</strong>
                <span>${sportGroups.map((group) => escapeHtml(group.sport.slice(category.length).replace(/^\s*\(|\)$/g, "").trim() || "ทั่วไป")).join(" · ")}</span>
                <small>${sportGroups.length} ประเภทการแข่งขัน · ${matchCount(sportGroups)} แมตช์</small>
              </span>
              <i class="fa-solid fa-chevron-right sport-category-arrow" aria-hidden="true"></i>
            </button>
          `).join("")}
        </div>
      </section>
    `);
  }

  container.innerHTML = groups.length ? groups.join("") : '<p class="empty-state">ยังไม่มีข้อมูลกำหนดการในหมวดนี้</p>';
}

function isRedWinner(result) {
  return /(?:^|\s)สีแดง\s*ชนะ(?:$|\s|\d)/.test(String(result || "").trim());
}

function getMatchResultText(match) {
  const teamNames = {
    red: "สีแดง",
    pink: "สีชมพู",
    blue: "สีฟ้า",
    purple: "สีม่วง"
  };
  const winner = teamNames[match.winnerTeamId];
  if (!winner) return match.result || "-";
  const score = String(match.result || "").match(/\d+\s*-\s*\d+/);
  return `${winner}ชนะ${score ? ` ${score[0]}` : ""}`;
}

const thaiMonths = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

const thaiMonthIndexes = {
  "ม.ค": 0, "มกราคม": 0,
  "ก.พ": 1, "กุมภาพันธ์": 1,
  "มี.ค": 2, "มีนาคม": 2,
  "เม.ย": 3, "เมษายน": 3,
  "พ.ค": 4, "พฤษภาคม": 4,
  "มิ.ย": 5, "มิถุนายน": 5,
  "ก.ค": 6, "กรกฎาคม": 6,
  "ส.ค": 7, "สิงหาคม": 7,
  "ก.ย": 8, "กันยายน": 8,
  "ต.ค": 9, "ตุลาคม": 9,
  "พ.ย": 10, "พฤศจิกายน": 10,
  "ธ.ค": 11, "ธันวาคม": 11
};

function parseThaiDate(value) {
  const match = String(value || "").match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s+([ก-๙.]+)\s+(\d{4})$/);
  if (!match) return null;

  const monthIndex = thaiMonthIndexes[match[3].replace(/\.$/, "")];
  if (monthIndex === undefined) return null;

  return {
    startDay: Number(match[1]),
    endDay: Number(match[2] || match[1]),
    monthIndex,
    buddhistYear: Number(match[4]),
    year: Number(match[4]) - 543
  };
}

function renderCalendar(calendar) {
  const monthDate = calendar.map((item) => parseThaiDate(item.date)).find(Boolean);
  if (!monthDate) return '<p class="empty-state">รูปแบบวันที่ในกำหนดการไม่ถูกต้อง</p>';

  const monthName = thaiMonths[monthDate.monthIndex];
  const daysInMonth = new Date(monthDate.year, monthDate.monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(monthDate.year, monthDate.monthIndex, 1).getDay();
  const eventsByDay = new Map();

  calendar.forEach((item) => {
    const date = parseThaiDate(item.date);
    if (!date || date.monthIndex !== monthDate.monthIndex || date.year !== monthDate.year) return;
    for (let day = date.startDay; day <= date.endDay; day += 1) {
      const events = eventsByDay.get(day) || [];
      events.push(item);
      eventsByDay.set(day, events);
    }
  });

  if (!selectedCalendarDay || selectedCalendarDay > daysInMonth) {
    selectedCalendarDay = monthDate.startDay;
  }

  const weekdays = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
  const emptyCells = Array.from({ length: firstWeekday }, () => '<span class="calendar-day empty" aria-hidden="true"></span>');
  const dayCells = Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    const events = eventsByDay.get(day) || [];
    const hasCheerPractice = events.some((item) => String(item.note || "").trim() === "ซ้อมเชียร์");
    const labels = events.slice(0, 2).map((item) => `
      <span class="calendar-event-label${String(item.note || "").trim() === "ซ้อมเชียร์" ? " cheer-practice-label" : ""}">
        <span class="calendar-event-dot" aria-hidden="true"></span>
        <span class="calendar-event-text">${escapeHtml(item.event)}</span>
      </span>
    `).join("");
    const more = events.length > 2 ? `<span class="calendar-more">+${events.length - 2}</span>` : "";
    const selected = day === selectedCalendarDay;
    const ariaLabel = `วันที่ ${day} ${monthName} ${monthDate.buddhistYear}${hasCheerPractice ? " เป็นวันซ้อมเชียร์" : events.length ? ` มี ${events.length} กิจกรรม` : " ไม่มีรายการกิจกรรม"}`;

    return `
      <button class="calendar-day${events.length ? " has-events" : ""}${hasCheerPractice ? " cheer-practice-day" : ""}${selected ? " selected" : ""}"
        type="button" data-calendar-day="${day}" aria-label="${escapeHtml(ariaLabel)}" aria-pressed="${selected}">
        <span class="calendar-day-number">${day}</span>
        ${hasCheerPractice ? '<span class="calendar-highlight-badge">ซ้อมเชียร์</span>' : ""}
        <span class="calendar-event-labels">${labels}${more}</span>
      </button>
    `;
  });
  const trailingCellCount = (7 - ((firstWeekday + daysInMonth) % 7)) % 7;
  const trailingCells = Array.from({ length: trailingCellCount }, () => '<span class="calendar-day empty" aria-hidden="true"></span>');

  const selectedEvents = eventsByDay.get(selectedCalendarDay) || [];
  const selectedEventMarkup = selectedEvents.length
    ? selectedEvents.map((item) => `
      <article class="calendar-event-detail${String(item.note || "").trim() === "ซ้อมเชียร์" ? " cheer-practice-detail" : ""}">
        <div class="calendar-event-detail-meta"><span>${escapeHtml(item.date)}</span><span>${escapeHtml(item.note)}</span></div>
        <h4>${escapeHtml(item.event)}</h4>
      </article>
    `).join("")
    : '<p class="calendar-empty">ไม่มีรายการกิจกรรมในวันนี้</p>';

  return `
    <section class="calendar-widget" aria-labelledby="calendar-title">
      <header class="calendar-widget-header">
        <div><p class="eyebrow">ACTIVITIES & PRACTICE</p><h2 id="calendar-title">กิจกรรมและวันซ้อม</h2></div>
        <span class="calendar-month-label">${monthName} ${monthDate.buddhistYear}</span>
      </header>
      <div class="calendar-weekdays" aria-hidden="true">${weekdays.map((day) => `<span>${day}</span>`).join("")}</div>
      <div class="calendar-grid" aria-label="ปฏิทินเดือน${monthName} ${monthDate.buddhistYear}">${emptyCells.join("")}${dayCells.join("")}${trailingCells.join("")}</div>
      <section class="calendar-day-detail" aria-live="polite">
        <h3>รายการวันที่ ${selectedCalendarDay} ${monthName} ${monthDate.buddhistYear}</h3>
        <div class="calendar-event-details">${selectedEventMarkup}</div>
      </section>
    </section>
  `;
}

async function loadGallery() {
  try {
    const [items, albums] = await Promise.all([
      loadData("data/gallery.json"),
      loadData("data/sport_albums.json")
    ]);
    renderGallery(Array.isArray(items) ? items : [], Array.isArray(albums) ? albums : []);
  } catch (error) {
    console.error(error);
    showMessage(document.querySelector("#gallery-grid"), "โหลดแกลเลอรีไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
}

function renderGallery(items, albums) {
  const grid = document.querySelector("#gallery-grid");
  const filterRow = document.querySelector("#gallery-filters");
  const searchInput = document.querySelector("#gallery-search");
  const albumHeading = document.querySelector("#gallery-album-heading");
  if (!grid || !filterRow || !albumHeading) return;

  if (!items.length && !albums.length) {
    showMessage(grid, "ยังไม่มีภาพในแกลเลอรี เพิ่มรายการภาพได้ใน data/gallery.json");
    return;
  }

  const categories = [
    "ทั้งหมด",
    ...new Set([
      ...items.map((item) => item.category).filter(Boolean),
      ...albums.map((album) => album.title).filter(Boolean)
    ])
  ];
  filterRow.innerHTML = categories.map((category) => `
    <button class="filter-button ${category === galleryCategory ? "active" : ""}" type="button" data-gallery-category="${escapeHtml(category)}">
      ${escapeHtml(category)}
    </button>
  `).join("");

  filterRow.querySelectorAll("[data-gallery-category]").forEach((button) => {
    button.addEventListener("click", () => {
      galleryCategory = button.dataset.galleryCategory;
      galleryAlbumId = null;
      renderGallery(items, albums);
    });
  });

  if (searchInput) {
    searchInput.value = gallerySearch;
    searchInput.oninput = () => {
      gallerySearch = searchInput.value.trim().toLowerCase();
      renderGallery(items, albums);
    };
  }

  const selectedAlbum = albums.find((album) => album.id === galleryAlbumId);
  const albumCategory = albums.find((album) => album.title === galleryCategory);
  const showAlbumPhotos = Boolean(selectedAlbum);
  const visibleAlbums = (galleryCategory === "ทั้งหมด" ? albums : albumCategory ? [albumCategory] : [])
    .filter((album) => {
      const searchable = `${album.title} ${album.images.length} รูป`.toLowerCase();
      return searchable.includes(gallerySearch) ||
        album.images.some((src) => src.toLowerCase().includes(gallerySearch));
    });
  const visibleItems = items.filter((item) => {
    const inCategory = galleryCategory === "ทั้งหมด" || item.category === galleryCategory;
    const searchable = `${item.caption || ""} ${item.category || ""}`.toLowerCase();
    return inCategory && searchable.includes(gallerySearch);
  });
  const photos = showAlbumPhotos
    ? selectedAlbum.images.map((src, index) => ({
        src,
        caption: `${selectedAlbum.title} · รูปที่ ${index + 1}`
      })).filter((photo) => `${photo.caption} ${photo.src}`.toLowerCase().includes(gallerySearch))
    : visibleItems;

  albumHeading.innerHTML = showAlbumPhotos ? `
    <div class="gallery-album-heading">
      <button class="filter-button" type="button" data-close-album>
        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> กลับไปหน้าอัลบั้ม
      </button>
      <div>
        <h2>${escapeHtml(selectedAlbum.title)}</h2>
        <p>${photos.length} รูปภาพ</p>
      </div>
    </div>
  ` : "";
  albumHeading.onclick = (event) => {
    if (!event.target.closest("[data-close-album]")) return;
    galleryAlbumId = null;
    renderGallery(items, albums);
  };

  const albumCards = visibleAlbums.map((album) => `
    <button class="gallery-album-card" type="button" data-open-album="${escapeHtml(album.id)}"
      aria-label="เปิดอัลบั้ม${escapeHtml(album.title)} มี ${album.images.length} รูป">
      <img src="${escapeHtml(album.images[0])}" alt="" loading="lazy">
      <span class="gallery-album-info">
        <strong>${escapeHtml(album.title)}</strong>
        <small>${album.images.length} รูปภาพ</small>
      </span>
      <i class="fa-solid fa-images gallery-album-icon" aria-hidden="true"></i>
    </button>
  `).join("");

  const photoCards = photos.map((item, index) => `
    <button class="gallery-card" type="button" data-gallery-index="${index}" aria-label="เปิดภาพ ${escapeHtml(item.caption)}">
      <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.caption)}" loading="lazy">
      <span class="gallery-caption">${escapeHtml(item.caption)}</span>
    </button>
  `).join("");

  grid.innerHTML = `${showAlbumPhotos ? "" : albumCards}${photoCards}`;
  if (!grid.children.length) {
    showMessage(grid, "ไม่พบรูปภาพที่ตรงกับคำค้นหรือหมวดหมู่");
    return;
  }

  grid.querySelectorAll("img").forEach((image) => {
    image.addEventListener("error", () => {
      const card = image.closest(".gallery-card, .gallery-album-card");
      if (card) card.classList.add("is-missing");
    }, { once: true });
  });

  grid.onclick = (event) => {
    const albumButton = event.target.closest("[data-open-album]");
    if (albumButton) {
      galleryAlbumId = albumButton.dataset.openAlbum;
      renderGallery(items, albums);
      return;
    }

    const button = event.target.closest("[data-gallery-index]");
    if (!button || button.classList.contains("is-missing")) return;
    const item = photos[Number(button.dataset.galleryIndex)];
    const image = button.querySelector("img");
    if (item && image && image.complete && image.naturalWidth > 0) openImageModal(item.src, item.caption);
  };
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

  const students = Array.isArray(data.students) ? data.students : [];

  const renderStudentCard = (member, featured = false) => {
    const image = member.image ? `<img src="${escapeHtml(member.image)}" alt="${escapeHtml(member.name)}" style="object-position: ${escapeHtml(member.imagePosition || "center 35%")}" loading="lazy">` : `<span class="student-avatar" aria-hidden="true">${escapeHtml((member.name || "R").charAt(0))}</span>`;
    return `
      <article class="student-card ${featured ? "student-card-featured" : ""}">
        <div class="student-photo">
          ${image}
          ${featured ? '<span class="student-rank"><i class="fa-solid fa-crown"></i> ประธานสี</span>' : ""}
        </div>
        <div class="student-info">
          <strong>${escapeHtml(member.name)}</strong>
          <span>${escapeHtml(member.role)}</span>
          <small>${escapeHtml(member.room || "คณะสีแดง")}</small>
        </div>
      </article>
    `;
  };

  if (!students.length) {
    document.querySelector("#student-members").innerHTML = '<p class="empty-state">ยังไม่มีข้อมูลทีมงาน</p>';
  } else {
    const chairman = students.find((member) => member.role === "ประธานสี");
    const leadership = students.filter((member) => ["รองประธานสี", "ประสานงานอิสระ"].includes(member.role));
    const departmentHeads = students.filter((member) => !["ประธานสี", "รองประธานสี", "ประสานงานอิสระ"].includes(member.role));

    document.querySelector("#student-members").innerHTML = `
      ${chairman ? `<div class="student-featured-row">${renderStudentCard(chairman, true)}</div>` : ""}
      ${leadership.length ? `
        <div class="student-section-label"><span>ทีมบริหาร</span></div>
        <div class="student-card-grid student-card-grid-leadership">
          ${leadership.map((member) => renderStudentCard(member)).join("")}
        </div>
      ` : ""}
      ${departmentHeads.length ? `
        <div class="student-section-label"><span>หัวหน้าตามฝ่าย</span></div>
        <div class="student-card-grid">
          ${departmentHeads.map((member) => renderStudentCard(member)).join("")}
        </div>
      ` : ""}
    `;

    document.querySelector("#student-members").querySelectorAll(".student-photo img").forEach((image) => {
      image.addEventListener("error", () => {
        const fallback = document.createElement("span");
        fallback.className = "student-avatar";
        fallback.textContent = (image.alt || "R").charAt(0);
        image.replaceWith(fallback);
      }, { once: true });
    });
  }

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
