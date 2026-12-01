document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  loadNews();
  loadSchedule();
  loadMembers();
});

function initTabs() {
  const navItems = document.querySelectorAll(".nav-item");
  const tabContents = document.querySelectorAll(".tab-content");

  navItems.forEach(item => {
    item.addEventListener("click", () => {
      const targetTab = item.getAttribute("data-tab");

      navItems.forEach(nav => nav.classList.remove("active"));
      tabContents.forEach(tab => tab.classList.remove("active"));

      item.classList.add("active");
      document.getElementById(targetTab).classList.add("active");
    });
  });
}

function loadNews() {
  fetch("data/news.json?v=" + new Date().getTime())
    .then(res => res.json())
    .then(data => {
      // Render Stories
      const storiesContainer = document.getElementById("stories-container");
      if (storiesContainer) {
        storiesContainer.innerHTML = data.stories.map(s => `
          <div class="story-item" onclick="alert('${s.title}')">
            <div class="story-ring">
              <div class="story-img">${s.title.substring(0, 2)}</div>
            </div>
            <span class="story-title">${s.title}</span>
          </div>
        `).join("");
      }

      // Render Posts Feed
      const feedContainer = document.getElementById("posts-feed");
      if (feedContainer) {
        feedContainer.innerHTML = data.posts.map(p => `
          <div class="post-card">
            <div class="post-header">
              <div class="member-avatar-mini">RED</div>
              <div>
                <div class="post-author">${p.author}</div>
                <div class="post-date">${p.date}</div>
              </div>
            </div>
            <div class="post-body">
              <div class="post-title">${p.title}</div>
              <div class="post-desc">${p.content}</div>
            </div>
          </div>
        `).join("");
      }
    })
    .catch(err => console.error("Error loading news:", err));
}

function loadSchedule() {
  fetch("data/schedule.json?v=" + new Date().getTime())
    .then(res => res.json())
    .then(data => {
      const scheduleContainer = document.getElementById("schedule-list");
      if (!scheduleContainer) return;

      let html = '<div class="section-title">📅 ตารางกิจกรรม & ซ้อม</div>';
      data.calendar.forEach(item => {
        html += `
          <div class="schedule-card">
            <div class="schedule-date">${item.date}</div>
            <div class="schedule-event">${item.event}</div>
            <div class="schedule-note">📍 ${item.note}</div>
          </div>
        `;
      });

      html += '<div class="section-title" style="margin-top:20px;">🏆 ตารางการแข่งขันกีฬา</div>';
      data.sports.forEach(sport => {
        html += `<h4 style="margin: 12px 16px 6px; color:#e50914;">${sport.sport}</h4>`;
        sport.matches.forEach(m => {
          html += `
            <div class="schedule-card" style="border-left-color: #333;">
              <div class="schedule-date">${m.date} | ${m.time}</div>
              <div class="schedule-event">${m.pair}</div>
              <div class="schedule-note">📍 ${m.court} (ผล: ${m.result})</div>
            </div>
          `;
        });
      });

      scheduleContainer.innerHTML = html;
    })
    .catch(err => console.error("Error loading schedule:", err));
}

function loadMembers() {
  fetch("data/members.json?v=" + new Date().getTime())
    .then(res => res.json())
    .then(data => {
      const memberContainer = document.getElementById("member-list");
      if (!memberContainer) return;

      memberContainer.innerHTML = data.committee.map(m => `
        <div class="member-card">
          <div class="member-avatar-mini">${m.name.charAt(0)}</div>
          <div class="member-info">
            <div class="member-name">${m.name}</div>
            <div class="member-role">${m.role}</div>
            <div class="member-room">🚪 ห้อง: ${m.room}</div>
          </div>
        </div>
      `).join("");
    })
    .catch(err => console.error("Error loading members:", err));
}

function openModal(imgSrc) {
  const modal = document.getElementById("image-modal");
  const modalImg = document.getElementById("modal-img");
  modal.style.display = "flex";
  modalImg.src = imgSrc;
}

function closeModal() {
  document.getElementById("image-modal").style.display = "none";
}
