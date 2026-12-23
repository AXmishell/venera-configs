/** @type {import('./_venera_.js')} */
// 腾讯动漫 (ac.qq.com / m.ac.qq.com)
// 列表/搜索/详情/章节均优先走移动端公开页面与接口，无需登录或 Cookie。
// 章节图片接口：/chapter/index/id/{comicId}/cid/{cid}?style=plain
// 返回两行文本：第一行为混淆后的 base64，第二行设置 window.nonce；
// 按 nonce 中的 "数字+字母" 片段从尾部依次删除对应字符后，base64 解码即得 JSON。
// 注意：VIP/付费章节接口会返回 canRead=false，仅含 1 张试读预览图，本源会提示无法免费阅读。
class TencentMH extends ComicSource {
  name = "腾讯动漫";

  key = "tencentmh";

  version = "1.0.0";

  minAppVersion = "1.6.0";

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/tencentmh.js";

  get mobileHeaders() {
    return {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: "https://m.ac.qq.com/",
    };
  }

  get pcHeaders() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: "https://ac.qq.com/",
    };
  }

  get imageHeaders() {
    return {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
      Referer: "https://m.ac.qq.com/",
    };
  }

  parseAttrs(text) {
    const attrs = {};
    const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(text || ""))) {
      attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
    }
    return attrs;
  }

  decodeEntities(text) {
    return String(text || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#x27;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
        String.fromCharCode(parseInt(n, 16))
      );
  }

  stripTags(html) {
    return this.decodeEntities(String(html || "").replace(/<[^>]*>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
  }

  fixUrl(url) {
    if (!url) return "";
    let u = this.decodeEntities(String(url)).trim();
    if (!u) return "";
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.indexOf("http://") === 0 || u.indexOf("https://") === 0) return u;
    if (u[0] === "/") return "https://m.ac.qq.com" + u;
    return u;
  }

  // 解析移动端页面中的 .comic-link（首页推荐、搜索、分类、排行通用）
  parseMobileComics(html) {
    const comics = [];
    const seen = {};
    const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html || ""))) {
      const attrs = this.parseAttrs(m[1]);
      const cls = attrs["class"] || "";
      if (!/(?:^|\s)comic-link(?:\s|$)/.test(cls)) continue;
      const href = attrs["href"] || "";
      const idMatch = href.match(/\/comic\/index\/id\/(\d+)/);
      if (!idMatch) continue;
      const id = idMatch[1];
      if (seen[id]) continue;

      const inner = m[2];
      const titleMatch =
        inner.match(
          /<strong[^>]*class="[^"]*comic-title[^"]*"[^>]*>([\s\S]*?)<\/strong>/
        ) || inner.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/);
      let title = titleMatch
        ? this.stripTags(titleMatch[1])
        : this.decodeEntities(attrs["title"] || "").trim();
      if (!title) continue;

      let cover = "";
      const imgTag = inner.match(/<img\b[^>]*>/);
      if (imgTag) {
        const imgAttrs = this.parseAttrs(imgTag[0].replace(/^<img/i, ""));
        cover = this.fixUrl(
          imgAttrs["src"] ||
            imgAttrs["data-src"] ||
            imgAttrs["data-original"] ||
            ""
        );
      }

      const tagM = inner.match(
        /<small[^>]*class="[^"]*comic-tag[^"]*"[^>]*>([\s\S]*?)<\/small>/
      );
      const descM = inner.match(
        /<small[^>]*class="[^"]*comic-desc[^"]*"[^>]*>([\s\S]*?)<\/small>/
      );
      const updateM = inner.match(
        /<small[^>]*class="[^"]*comic-update[^"]*"[^>]*>([\s\S]*?)<\/small>/
      );

      let tags = tagM
        ? this.stripTags(tagM[1]).split(/\s+/).filter(Boolean)
        : [];
      let description = descM ? this.stripTags(descM[1]) : "";
      // 首页部分推荐卡片把题材放在 comic-desc 中，而不是 comic-tag
      if (
        !tagM &&
        description &&
        description.length <= 40 &&
        !/[，。！？,.!?；;]/.test(description)
      ) {
        tags = description.split(/\s+/).filter(Boolean);
        description = "";
      }
      const subTitle = updateM ? this.stripTags(updateM[1]) : "";

      seen[id] = true;
      comics.push(
        new Comic({
          id: id,
          title: title,
          subTitle: subTitle,
          cover: cover,
          tags: tags,
          description: description,
        })
      );
    }
    return comics;
  }

  async loadHome() {
    const res = await Network.get("https://m.ac.qq.com/", this.mobileHeaders);
    if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
    const html = res.body || "";
    const re = /<section\s+class="([^"]*mod-item[^"]*)"[^>]*>/g;
    const starts = [];
    let m;
    while ((m = re.exec(html))) {
      starts.push({
        cls: m[1],
        start: m.index,
        contentStart: re.lastIndex,
      });
    }
    const fallbackNames = {
      recommend: "推荐",
      "hot-comic": "热门",
      "rank-comic": "排行榜",
      "exclusive-comic": "独家",
    };
    const result = [];
    for (let i = 0; i < starts.length; i++) {
      const end = i + 1 < starts.length ? starts[i + 1].start : html.length;
      const block = html.slice(starts[i].contentStart, end);
      const titleM = block.match(
        /<h2[^>]*class="[^"]*sub-title[^"]*"[^>]*>([\s\S]*?)<\/h2>/
      );
      let title = titleM ? this.stripTags(titleM[1]) : "";
      const comics = this.parseMobileComics(block);
      if (comics.length === 0) continue;
      if (!title) {
        const clsKey = starts[i].cls
          .split(/\s+/)
          .find((c) => fallbackNames[c]);
        title = (clsKey && fallbackNames[clsKey]) || `推荐${result.length + 1}`;
      }
      result.push({ title: title, comics: comics, viewMore: null });
    }
    if (result.length === 0) throw "首页推荐解析失败";
    return result;
  }

  async loadLatest(page) {
    const p = page || 1;
    const url = `https://ac.qq.com/Comic/all/page/${p}/search/time`;
    const res = await Network.get(url, this.pcHeaders);
    if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
    const html = res.body || "";
    const comics = [];
    const seen = {};
    const re =
      /<li[^>]*class="[^"]*ret-search-item[^"]*"[^>]*>([\s\S]*?)<\/li>/g;
    let m;
    while ((m = re.exec(html))) {
      const block = m[1];
      const idM = block.match(/\/Comic\/comicInfo\/id\/(\d+)/i);
      if (!idM) continue;
      const id = idM[1];
      if (seen[id]) continue;
      const titleM = block.match(
        /<h3[^>]*class="[^"]*ret-works-title[^"]*"[^>]*>[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>/
      );
      if (!titleM) continue;
      const aAttrs = this.parseAttrs(titleM[1]);
      const title =
        this.decodeEntities(aAttrs["title"] || "").trim() ||
        this.stripTags(titleM[2]);
      if (!title) continue;

      let cover = "";
      const imgTag = block.match(/<img\b[^>]*>/);
      if (imgTag) {
        const imgAttrs = this.parseAttrs(imgTag[0].replace(/^<img/i, ""));
        cover = this.fixUrl(
          imgAttrs["data-original"] || imgAttrs["src"] || ""
        );
        if (cover.indexOf("blank.gif") >= 0) cover = "";
      }

      const authorM = block.match(
        /<p[^>]*class="[^"]*ret-works-author[^"]*"[^>]*>([\s\S]*?)<\/p>/
      );
      const author = authorM ? this.stripTags(authorM[1]) : "";

      const tagsM = block.match(
        /<p[^>]*class="[^"]*ret-works-tags[^"]*"[^>]*>([\s\S]*?)<\/p>/
      );
      const tags = [];
      if (tagsM) {
        const spanRe = /<span\b[^>]*>([\s\S]*?)<\/span>/g;
        let sm;
        while ((sm = spanRe.exec(tagsM[1]))) {
          const t = this.stripTags(sm[1]);
          if (t) tags.push(t);
        }
      }

      seen[id] = true;
      comics.push(
        new Comic({
          id: id,
          title: title,
          subTitle: author,
          cover: cover,
          tags: tags,
          description: "",
        })
      );
    }

    const totalM = html.match(
      /ret-result-num[\s\S]*?<em>(\d+)<\/em>/
    );
    const hasNext = /<link\s+rel="next"/i.test(html);
    let maxPage;
    if (totalM) {
      const total = parseInt(totalM[1], 10);
      maxPage = Math.max(1, Math.ceil(total / 12));
    } else {
      maxPage = hasNext ? p + 1 : p;
    }
    return { comics: comics, maxPage: maxPage };
  }

  explore = [
    {
      title: "首页推荐",
      type: "multiPartPage",
      load: async () => this.loadHome(),
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => this.loadLatest(page),
    },
  ];

  category = {
    title: "腾讯动漫",
    parts: [
      {
        name: "推荐分类",
        type: "fixed",
        categories: [
          {
            label: "条漫",
            target: {
              page: "category",
              attributes: { category: "条漫", param: "tm" },
            },
          },
          {
            label: "独家",
            target: {
              page: "category",
              attributes: { category: "独家", param: "dj" },
            },
          },
          {
            label: "完结",
            target: {
              page: "category",
              attributes: { category: "完结", param: "wj" },
            },
          },
          {
            label: "日漫",
            target: {
              page: "category",
              attributes: { category: "日漫", param: "rm" },
            },
          },
        ],
      },
      {
        name: "题材分类",
        type: "fixed",
        categories: [
          {
            label: "恋爱",
            target: {
              page: "category",
              attributes: { category: "恋爱", param: "na" },
            },
          },
          {
            label: "玄幻",
            target: {
              page: "category",
              attributes: { category: "玄幻", param: "xh" },
            },
          },
          {
            label: "热血",
            target: {
              page: "category",
              attributes: { category: "热血", param: "rx" },
            },
          },
          {
            label: "悬疑",
            target: {
              page: "category",
              attributes: { category: "悬疑", param: "xy" },
            },
          },
          {
            label: "少女",
            target: {
              page: "category",
              attributes: { category: "少女", param: "sv" },
            },
          },
          {
            label: "韩漫",
            target: {
              page: "category",
              attributes: { category: "韩漫", param: "hm" },
            },
          },
          {
            label: "科幻",
            target: {
              page: "category",
              attributes: { category: "科幻", param: "kh" },
            },
          },
          {
            label: "逗比",
            target: {
              page: "category",
              attributes: { category: "逗比", param: "db" },
            },
          },
          {
            label: "校园",
            target: {
              page: "category",
              attributes: { category: "校园", param: "qcxy" },
            },
          },
          {
            label: "都市",
            target: {
              page: "category",
              attributes: { category: "都市", param: "ds" },
            },
          },
          {
            label: "治愈",
            target: {
              page: "category",
              attributes: { category: "治愈", param: "zy" },
            },
          },
          {
            label: "恐怖",
            target: {
              page: "category",
              attributes: { category: "恐怖", param: "kb" },
            },
          },
          {
            label: "妖怪",
            target: {
              page: "category",
              attributes: { category: "妖怪", param: "yg" },
            },
          },
        ],
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const typeMap = {
        条漫: "tm",
        独家: "dj",
        完结: "wj",
        日漫: "rm",
        恋爱: "na",
        玄幻: "xh",
        热血: "rx",
        悬疑: "xy",
        少女: "sv",
        韩漫: "hm",
        科幻: "kh",
        逗比: "db",
        校园: "qcxy",
        都市: "ds",
        治愈: "zy",
        恐怖: "kb",
        妖怪: "yg",
      };
      const type = param || typeMap[category] || "na";
      const rank =
        Array.isArray(options) && options[0] ? options[0] : "pgv";
      const p = page || 1;
      const url = `https://m.ac.qq.com/category/listAll/type/${encodeURIComponent(
        type
      )}/rank/${encodeURIComponent(rank)}?page=${p}&pageSize=15&style=items`;
      const res = await Network.get(url, this.mobileHeaders);
      if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
      const comics = this.parseMobileComics(res.body || "");
      return {
        comics: comics,
        maxPage: comics.length >= 10 ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["pgv-人气", "upt-更新", "fav-收藏"],
      },
    ],
    ranking: {
      options: [
        "pay-畅销榜",
        "new-新作榜",
        "hot-真香榜",
        "rise-飙升榜",
      ],
      load: async (option, page) => {
        const p = page || 1;
        const url = `https://m.ac.qq.com/rank/index?type=${encodeURIComponent(
          option
        )}&page=${p}&pageSize=10&style=items`;
        const res = await Network.get(url, this.mobileHeaders);
        if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
        const comics = this.parseMobileComics(res.body || "");
        return {
          comics: comics,
          maxPage: comics.length >= 10 ? p + 1 : p,
        };
      },
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const kw = String(keyword || "").trim();
      if (!kw) throw "搜索关键词不能为空";
      const p = page || 1;
      const url = `https://m.ac.qq.com/search/result?word=${encodeURIComponent(
        kw
      )}&page=${p}`;
      const res = await Network.get(url, this.mobileHeaders);
      if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
      const comics = this.parseMobileComics(res.body || "");
      return {
        comics: comics,
        maxPage: comics.length >= 10 ? p + 1 : p,
      };
    },
    optionList: [],
    enableTagsSuggestions: false,
  };

  decodeChapterPlain(body) {
    const text = String(body || "").replace(/^\s+|\s+$/g, "");
    if (!text) throw "章节数据为空";
    const lines = text.split(/\r?\n/);
    let rawLine = "";
    let nonceLine = "";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (!rawLine && /^[A-Za-z0-9+/=]{50,}$/.test(line)) {
        rawLine = line;
      }
      if (
        line.indexOf("nonce") >= 0 ||
        (line.indexOf("non") >= 0 && line.indexOf("ce") >= 0)
      ) {
        nonceLine = line;
      }
    }
    if (!rawLine) throw "章节数据格式异常";

    let nonce = "";
    if (nonceLine) {
      const win = {};
      const scriptLine = nonceLine
        .replace(/^<script[^>]*>/i, "")
        .replace(/<\/script>$/i, "")
        .trim();
      try {
        new Function("window", scriptLine)(win);
      } catch (_) {
        // 忽略解析失败，下面会给出中文提示
      }
      if (win.nonce) nonce = String(win.nonce);
    }
    if (!nonce) throw "章节数据解析失败";

    const raw = rawLine.split("");
    const tokens = nonce.match(/\d+[a-zA-Z]+/g) || [];
    for (let i = tokens.length - 1; i >= 0; i--) {
      const token = tokens[i];
      const pos = parseInt(token, 10) & 255;
      const letters = token.replace(/\d+/g, "");
      if (pos >= 0 && pos <= raw.length) {
        raw.splice(pos, letters.length);
      }
    }

    let b64 = raw.join("").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";
    let jsonText;
    try {
      jsonText = Convert.decodeUtf8(Convert.decodeBase64(b64));
    } catch (_) {
      throw "章节数据解码失败";
    }
    try {
      return JSON.parse(jsonText);
    } catch (_) {
      throw "章节数据解析失败";
    }
  }

  async loadInfo(id) {
    const comicId = String(id || "").trim();
    if (!comicId) throw "无效的漫画ID";
    const url = `https://m.ac.qq.com/comic/index/id/${encodeURIComponent(
      comicId
    )}`;
    const res = await Network.get(url, this.mobileHeaders);
    if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
    const html = res.body || "";

    let ldData = null;
    const ldMatch = html.match(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/
    );
    if (ldMatch) {
      try {
        const ld = JSON.parse(ldMatch[1]);
        const graph = ld && ld["@graph"];
        if (Array.isArray(graph)) {
          ldData =
            graph.find((x) => x && x["@type"] === "ComicSeries") ||
            graph.find((x) => x && x.name) ||
            null;
        }
        if (!ldData && ld && ld["@type"]) ldData = ld;
      } catch (_) {
        ldData = null;
      }
    }

    let title = ldData && ldData.name ? String(ldData.name).trim() : "";
    if (!title) {
      const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
      title = h1 ? this.stripTags(h1[1]) : "";
    }
    if (!title) {
      const og =
        html.match(
          /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/
        ) ||
        html.match(
          /<meta[^>]+content="([^"]*)"[^>]+property="og:title"/
        );
      title = og ? this.decodeEntities(og[1]).trim() : "";
    }

    let cover = "";
    if (ldData && ldData.image) {
      cover = Array.isArray(ldData.image) ? ldData.image[0] : ldData.image;
      if (cover && typeof cover === "object") cover = cover.url || "";
    }
    if (!cover) {
      const coverTag = html.match(
        /<img\b[^>]*class="[^"]*head-cover[^"]*"[^>]*>/
      );
      if (coverTag) {
        const ca = this.parseAttrs(coverTag[0].replace(/^<img/i, ""));
        cover = ca["src"] || ca["data-src"] || "";
      }
    }
    if (!cover) {
      const ogImg =
        html.match(
          /<meta[^>]+property="og:image"[^>]+content="([^"]*)"/
        ) ||
        html.match(
          /<meta[^>]+content="([^"]*)"[^>]+property="og:image"/
        );
      if (ogImg) cover = ogImg[1];
    }
    cover = this.fixUrl(cover);

    let description =
      ldData && ldData.description
        ? String(ldData.description).trim()
        : "";
    if (!description) {
      const descM = html.match(
        /<div[^>]*class="[^"]*head-info-desc[^"]*"[^>]*>([\s\S]*?)<\/div>/
      );
      description = descM ? this.stripTags(descM[1]) : "";
    }
    if (!description) {
      const ogDesc =
        html.match(
          /<meta[^>]+property="og:description"[^>]+content="([^"]*)"/
        ) ||
        html.match(
          /<meta[^>]+content="([^"]*)"[^>]+property="og:description"/
        );
      if (ogDesc) description = this.decodeEntities(ogDesc[1]).trim();
    }

    let authors = [];
    if (ldData && Array.isArray(ldData.author)) {
      authors = ldData.author
        .map((a) => (typeof a === "string" ? a : (a && a.name) || ""))
        .map((s) => String(s).trim())
        .filter(Boolean);
    } else if (ldData && ldData.author && ldData.author.name) {
      authors = [String(ldData.author.name).trim()];
    }
    if (authors.length === 0) {
      const authorBlock = html.match(
        /<ul[^>]*class="[^"]*author-list[^"]*"[^>]*>([\s\S]*?)<\/ul>/
      );
      if (authorBlock) {
        const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/g;
        let lm;
        while ((lm = liRe.exec(authorBlock[1]))) {
          const name = this.stripTags(
            lm[1].replace(/<img\b[^>]*>/gi, "")
          );
          if (name) authors.push(name);
        }
      }
    }

    let tagList = [];
    if (ldData && Array.isArray(ldData.genre)) {
      tagList = ldData.genre.map((x) => String(x).trim()).filter(Boolean);
    } else if (ldData && typeof ldData.genre === "string") {
      tagList = [ldData.genre.trim()].filter(Boolean);
    }
    if (tagList.length === 0) {
      const tagM = html.match(/标签[：:]([^。<]+)/);
      if (tagM) tagList = tagM[1].split(/[、,，\s]+/).filter(Boolean);
    }

    let statusText = "";
    if (ldData && ldData.creativeWorkStatus) {
      const s = String(ldData.creativeWorkStatus).toLowerCase();
      if (s.indexOf("ongoing") >= 0) statusText = "连载中";
      else if (s.indexOf("completed") >= 0 || s.indexOf("finished") >= 0)
        statusText = "已完结";
      else statusText = String(ldData.creativeWorkStatus);
    }
    if (!statusText) {
      const st = html.match(/<span>\s*(连载中|已完结)/);
      if (st) statusText = st[1];
    }
    const trialM = html.match(/可试读至\s*(\d+)\s*话/);

    const chapterList = [];
    const seenCid = {};
    const linkRe =
      /<a\b[^>]*\bclass="[^"]*\bchapter-link\b[^"]*"[^>]*>/g;
    let lm;
    while ((lm = linkRe.exec(html))) {
      const attrs = this.parseAttrs(lm[0].replace(/^<a/i, ""));
      let cid = attrs["data-cid"] || "";
      if (!cid) {
        const hm = (attrs["href"] || "").match(
          /\/cid\/([A-Za-z0-9_-]+)/
        );
        if (hm) cid = hm[1];
      }
      if (!cid || seenCid[cid]) continue;
      const seq = parseInt(
        attrs["data-seq"] || attrs["data-seqno"] || "0",
        10
      );
      let name = attrs["title"] || "";
      name = name
        .replace(/^.*?[：:]\s*/, "")
        .replace(/\s*更新时间[：:].*$/, "")
        .trim();
      if (!name) name = `第${!isNaN(seq) && seq > 0 ? seq : cid}话`;
      name = this.decodeEntities(name);
      seenCid[cid] = true;
      chapterList.push({
        cid: cid,
        seq: isNaN(seq) ? 0 : seq,
        name: name,
      });
    }
    chapterList.sort((a, b) => {
      if (a.seq !== b.seq) return a.seq - b.seq;
      const na = parseInt(a.cid, 10);
      const nb = parseInt(b.cid, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return 0;
    });
    const chapters = {};
    for (const c of chapterList) {
      chapters[c.cid] = c.name;
    }
    if (!ldData && !title && chapterList.length === 0) {
      throw "漫画不存在或已下架";
    }

    const tags = {};
    if (authors.length > 0) tags["作者"] = authors;
    if (tagList.length > 0) tags["标签"] = tagList;
    if (statusText) tags["状态"] = [statusText];
    if (trialM) tags["试读"] = [`可试读至第${trialM[1]}话`];

    return new ComicDetails({
      title: title || `漫画 ${comicId}`,
      subtitle: authors.join(" / "),
      cover: cover,
      description: description,
      tags: tags,
      chapters: chapters,
      url: url,
    });
  }

  async loadEp(comicId, epId) {
    const cidComic = String(comicId || "").trim();
    let cidEp = String(epId || "").trim();
    if (!cidComic || !cidEp) throw "无效的漫画或章节ID";
    const cidMatch = cidEp.match(/([A-Za-z0-9_-]+)$/);
    if (cidMatch) cidEp = cidMatch[1];
    const url = `https://m.ac.qq.com/chapter/index/id/${encodeURIComponent(
      cidComic
    )}/cid/${encodeURIComponent(cidEp)}?style=plain`;
    const res = await Network.get(url, this.mobileHeaders);
    if (res.status === 404) throw "章节不存在或已下架";
    if (res.status !== 200) throw `请求失败: HTTP ${res.status}`;
    const data = this.decodeChapterPlain(res.body || "");
    if (!data || !data.chapter) throw "章节数据解析失败";
    if (data.chapter.canRead === false) {
      throw "该章节为 VIP 或付费章节，暂不支持免费阅读";
    }
    const list = Array.isArray(data.picture) ? data.picture : [];
    const images = [];
    for (const pic of list) {
      let imgUrl =
        pic && (pic.url || pic.src) ? String(pic.url || pic.src) : "";
      if (!imgUrl) continue;
      if (imgUrl.indexOf("//") === 0) imgUrl = "https:" + imgUrl;
      images.push(imgUrl);
    }
    if (images.length === 0) throw "未获取到章节图片";
    return { images: images };
  }

  comic = {
    loadInfo: (id) => this.loadInfo(id),
    loadEp: (comicId, epId) => this.loadEp(comicId, epId),
    onImageLoad: (url, comicId, epId) => {
      return {
        url: url,
        headers: this.imageHeaders,
      };
    },
    onThumbnailLoad: (url) => {
      return {
        headers: this.imageHeaders,
      };
    },
    idMatch: "^(\\d+)$",
    link: {
      domains: ["m.ac.qq.com", "ac.qq.com"],
      linkToId: (url) => {
        const text = String(url || "");
        const m =
          text.match(
            /(?:comic\/index|Comic\/(?:ComicInfo|comicInfo)|ComicView\/index|chapter\/index)\/.*?id\/(\d+)/i
          ) || text.match(/[?&](?:id|comicId)=(\d+)/i);
        return m ? m[1] : null;
      },
    },
    enableTagsTranslate: false,
  };
}
