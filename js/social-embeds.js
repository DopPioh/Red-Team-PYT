window.SocialEmbeds = (() => {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

  function getEmbedUrl(post) {
    try {
      const url = new URL(post.url);
      if (url.protocol !== "https:") return null;

      if (
        post.platform === "facebook" &&
        ["facebook.com", "www.facebook.com", "m.facebook.com"].includes(url.hostname) &&
        /^\/(reel|watch|videos|share\/(v|r))\//i.test(url.pathname)
      ) {
        return `https://www.facebook.com/plugins/video.php?height=476&href=${encodeURIComponent(url.href)}&show_text=false&width=267&t=0`;
      }

      if (post.platform === "instagram" && ["instagram.com", "www.instagram.com"].includes(url.hostname)) {
        const match = url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/i);
        if (match) return `https://www.instagram.com/${match[1]}/${match[2]}/embed/`;
      }
    } catch (error) {
      console.error(`ลิงก์โพสต์โซเชียลไม่ถูกต้อง (${post.id})`, error);
    }

    return null;
  }

  async function loadPosts() {
    const response = await fetch("data/social_embeds.json");
    if (!response.ok) throw new Error(`โหลด data/social_embeds.json ไม่สำเร็จ (${response.status})`);
    const data = await response.json();
    if (!data || !Array.isArray(data.posts)) {
      throw new Error("รูปแบบ data/social_embeds.json ไม่ถูกต้อง: ต้องมีรายการ posts");
    }
    return data.posts;
  }

  function render(post) {
    const src = getEmbedUrl(post);
    if (!src) {
      console.error(`ไม่รองรับลิงก์ ${post.platform} ในโพสต์ ${post.id}`);
      return '<div class="feed-embed-error" role="status">ไม่สามารถแสดงโพสต์นี้ได้ กรุณาตรวจสอบ platform และ url ใน data/social_embeds.json</div>';
    }

    return `
      <div class="feed-embed feed-embed--${escapeHtml(post.platform)}">
        <iframe
          src="${escapeHtml(src)}"
          title="${escapeHtml(post.title || "โพสต์โซเชียล")}"
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
          allowfullscreen></iframe>
      </div>
    `;
  }

  return { loadPosts, render };
})();
