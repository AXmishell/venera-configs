/** @type {import('./_venera_.js')} */
/**
 * 漫本 (www.manben.com)
 *
 * - 列表/分类/更新分页接口: POST /mh-list/pagerdata.ashx 或 /mh-updated/pagerdata.ashx
 * - 搜索: GET /search?title=xxx&language=1&f=2（结果一次返回，无分页）
 * - 详情: /mh-{slug}/
 * - 章节: /m{chapterId}/
 * - 图片: POST /imageshow.ashx?d=... 返回 `var chapterimage={...}`
 *   其中 Images 为当前逻辑页图片，ImagePix 为图片前缀，IsEnd 标记最后一页。
 */
class Manben extends ComicSource {
  name = "漫本";

  key = "manben";

  version = "1.0.0";

  minAppVersion = "1.6.0";

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/manben.js";

  base = "https://www.manben.com";

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.base + "/",
    };
  }

  cleanText(text) {
    return String(text == null ? "" : text)
      .replace(/\s+/g, " ")
      .trim();
  }

  absUrl(url) {
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (url.indexOf("//") === 0) return "https:" + url;
    if (url.charAt(0) === "/") return this.base + url;
    return this.base + "/" + url;
  }

  normalizeId(id) {
    let s = String(id == null ? "" : id).trim();
    let m = s.match(/(?:^|\/)(mh-[A-Za-z0-9\-_]+)\/?$/);
    if (m) return m[1];
    return s.replace(/^\/+|\/+$/g, "");
  }

  toUrl(id) {
    let s = String(id == null ? "" : id).trim();
    if (/^https?:\/\//i.test(s)) return s;
    return this.base + "/" + this.normalizeId(s) + "/";
  }

  chapterNumber(name) {
    let m = String(name || "").match(/第\s*(\d+(?:\.\d+)?)\s*[回话話章集]/);
    return m ? parseFloat(m[1]) : null;
  }

  // ---------- 列表/分页接口 ----------

  async loadPager(path, params, refererPath, page) {
    let url = this.base + path + "?d=" + Date.now();
    let body = Object.keys(params)
      .map(
        (k) =>
          encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k])),
      )
      .join("&");
    let headers = {
      ...this.headers,
      Referer: this.base + refererPath,
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    };
    let res = await Network.post(url, headers, body);
    if (res.status !== 200) {
      throw `请求失败: ${res.status}`;
    }
    let data;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      throw "列表数据解析失败";
    }
    if (!Array.isArray(data)) {
      throw "列表数据格式异常";
    }
    let comics = [];
    let seen = {};
    for (let item of data) {
      if (!item || !item.Url) continue;
      let id = this.normalizeId(item.Url);
      if (!id || seen[id]) continue;
      seen[id] = true;
      let authors = Array.isArray(item.Author) ? item.Author : [];
      let tags = Array.isArray(item.TagList) ? item.TagList : [];
      comics.push(
        new Comic({
          id: id,
          title: this.cleanText(item.Title || id),
          subTitle: authors.join(" / "),
          cover: this.absUrl(item.BigPic || item.Pic || ""),
          tags: tags,
          description: this.cleanText(item.Content || ""),
        }),
      );
    }
    let current = page || 1;
    let maxPage = current;
    if (data.length >= 10) {
      maxPage = current + 1;
    } else if (data.length === 0 && current > 1) {
      maxPage = current - 1;
    }
    return { comics: comics, maxPage: maxPage };
  }

  explore = [
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: (page) => {
        let p = page || 1;
        return this.loadPager(
          "/mh-updated/pagerdata.ashx",
          { t: 8, pageindex: p, sc: 1 },
          "/mh-updated/",
          p,
        );
      },
    },
    {
      title: "人气漫画",
      type: "multiPageComicList",
      load: (page) => {
        let p = page || 1;
        return this.loadPager(
          "/mh-list/pagerdata.ashx",
          {
            t: 2,
            pageindex: p,
            sc: 1,
            tsort: 4,
            tagid: 0,
            tst: 0,
            tarea: 0,
            tgroup: 0,
            tnm: "",
          },
          "/mh-list/",
          p,
        );
      },
    },
    {
      title: "更新时间",
      type: "multiPageComicList",
      load: (page) => {
        let p = page || 1;
        return this.loadPager(
          "/mh-list/pagerdata.ashx",
          {
            t: 2,
            pageindex: p,
            sc: 1,
            tsort: 2,
            tagid: 0,
            tst: 0,
            tarea: 0,
            tgroup: 0,
            tnm: "",
          },
          "/mh-list/",
          p,
        );
      },
    },
  ];

  // ---------- 分类 ----------

  category = {
    title: "漫本分类",
    parts: [
      {
        name: "进度",
        type: "fixed",
        itemType: "category",
        categories: ["全部", "连载", "完结"],
        categoryParams: ["", "tst=1", "tst=2"],
      },
      {
        name: "标签",
        type: "fixed",
        itemType: "category",
        categories: [
          "全部",
          "搞笑",
          "奇幻",
          "热血",
          "悬疑",
          "格斗",
          "科幻",
          "励志",
          "校园",
          "爱情",
          "日常",
          "战争",
          "其他",
        ],
        categoryParams: [
          "",
          "tagid=37",
          "tagid=14",
          "tagid=31",
          "tagid=17",
          "tagid=28",
          "tagid=25",
          "tagid=10",
          "tagid=1",
          "tagid=26",
          "tagid=7",
          "tagid=12",
          "tagid=3",
        ],
      },
      {
        name: "受众",
        type: "fixed",
        itemType: "category",
        categories: ["全部", "少年向", "少女向", "青年向"],
        categoryParams: ["", "tgroup=1", "tgroup=2", "tgroup=3"],
      },
      {
        name: "地区",
        type: "fixed",
        itemType: "category",
        categories: ["全部", "港台", "日韩", "大陆", "欧美"],
        categoryParams: ["", "tarea=35", "tarea=36", "tarea=37", "tarea=52"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let p = page || 1;
      let params = {
        t: 2,
        pageindex: p,
        sc: 1,
        tsort: 2,
        tagid: 0,
        tst: 0,
        tarea: 0,
        tgroup: 0,
        tnm: "",
      };
      if (options && options.length > 0 && options[0]) {
        params.tsort = parseInt(options[0], 10) || 2;
      }
      if (param) {
        for (let pair of String(param).split("&")) {
          if (!pair) continue;
          let idx = pair.indexOf("=");
          let key = idx >= 0 ? pair.substring(0, idx) : pair;
          let value = idx >= 0 ? pair.substring(idx + 1) : "";
          if (key) params[key] = value;
        }
      }
      return this.loadPager(
        "/mh-list/pagerdata.ashx",
        params,
        "/mh-list/",
        p,
      );
    },
    optionList: [
      {
        type: "select",
        label: "排序",
        options: ["2-更新时间", "4-热门人气"],
        default: "2-更新时间",
      },
    ],
  };

  // ---------- 搜索 ----------

  search = {
    load: async (keyword, options, page) => {
      let kw = this.cleanText(keyword);
      if (!kw) {
        return { comics: [], maxPage: 1 };
      }
      let url =
        this.base +
        "/search?title=" +
        encodeURIComponent(kw) +
        "&language=1&f=2";
      let res = await Network.get(url, this.headers);
      if (res.status !== 200) {
        throw `请求失败: ${res.status}`;
      }
      let doc = new HtmlDocument(res.body);
      let comics = [];
      let seen = {};
      for (let item of doc.querySelectorAll(".bookList_2 .item")) {
        let link = item.querySelector("p.title a") || item.querySelector("a");
        if (!link) continue;
        let href = link.attributes["href"] || "";
        let m = href.match(/^\/(mh-[A-Za-z0-9\-_]+)\/?$/);
        if (!m) continue;
        let id = m[1];
        if (seen[id]) continue;
        let img = item.querySelector("img.cover") || item.querySelector("img");
        let title = this.cleanText(
          link.text || (img && img.attributes["alt"]) || id,
        );
        let tip = item.querySelector("p.tip");
        seen[id] = true;
        comics.push(
          new Comic({
            id: id,
            title: title,
            cover: img ? this.absUrl(img.attributes["src"] || "") : "",
            description: tip ? this.cleanText(tip.text) : "",
          }),
        );
      }
      doc.dispose();
      return { comics: comics, maxPage: 1 };
    },
    enableTagsSuggestions: false,
  };

  // ---------- 详情/章节 ----------

  async loadInfo(id) {
    let url = this.toUrl(id);
    let res = await Network.get(url, this.headers);
    if (res.status !== 200) {
      throw `请求失败: ${res.status}`;
    }
    let doc = new HtmlDocument(res.body);

    let coverImg = doc.querySelector(".comicInfo .cover img");
    let cover = coverImg ? this.absUrl(coverImg.attributes["src"] || "") : "";

    let title = coverImg
      ? this.cleanText(coverImg.attributes["alt"] || "")
      : "";
    if (!title) {
      let titleEl = doc.querySelector(".comicInfo .title");
      if (titleEl) {
        title = this.cleanText(titleEl.text)
          .replace(/[\d.]+\s*分\s*\d*\s*人?评价/g, "")
          .trim();
      }
    }
    if (!title) title = this.normalizeId(id);

    let authors = [];
    for (let a of doc.querySelectorAll(".comicInfo .info a.avatar")) {
      let name = this.cleanText(a.text);
      if (name && authors.indexOf(name) < 0) authors.push(name);
    }

    let descEl = doc.querySelector(".comicInfo p.content");
    let description = descEl ? this.cleanText(descEl.text) : "";

    let typeList = [];
    let status = "";
    for (let span of doc.querySelectorAll(".comicInfo .info p span")) {
      let t = String(span.text || "").replace(/\s+/g, "");
      let tm = t.match(/^(?:类别|類型|类型)[：:](.+)$/);
      if (tm) {
        for (let s of tm[1].split(/[\/,，、]/)) {
          let v = s.trim();
          if (v && typeList.indexOf(v) < 0) typeList.push(v);
        }
      }
      let sm = t.match(/^(?:状态|狀態)[：:](.+)$/);
      if (sm) status = sm[1].trim();
    }

    let tags = {};
    if (authors.length > 0) tags["作者"] = authors;
    if (typeList.length > 0) tags["类型"] = typeList;
    if (status) tags["状态"] = [status];

    let chapterList = [];
    let seen = {};
    for (let a of doc.querySelectorAll("#chapterlistload a")) {
      let href = a.attributes["href"] || "";
      let hm = href.match(/^\/m(\d+)\/?$/);
      if (!hm) continue;
      let epId = hm[1];
      if (seen[epId]) continue;
      let name = this.cleanText(a.text) || "第" + epId + "话";
      seen[epId] = true;
      chapterList.push({
        id: epId,
        name: name,
        num: this.chapterNumber(name),
      });
    }
    chapterList.sort((a, b) => {
      if (a.num === null && b.num === null) return 0;
      if (a.num === null) return 1;
      if (b.num === null) return -1;
      return a.num - b.num;
    });
    let chapters = {};
    for (let c of chapterList) {
      chapters[c.id] = c.name;
    }

    let recommend = [];
    let recSeen = {};
    for (let item of doc.querySelectorAll(
      ".otherMore .bookList_1 .item",
    )) {
      let link = item.querySelector("a");
      if (!link) continue;
      let href = link.attributes["href"] || "";
      let rm = href.match(/^\/(mh-[A-Za-z0-9\-_]+)\/?$/);
      if (!rm) continue;
      let rid = rm[1];
      if (recSeen[rid] || rid === this.normalizeId(id)) continue;
      let img = item.querySelector("img.cover") || item.querySelector("img");
      let titleEl = item.querySelector("p.title a") || link;
      recSeen[rid] = true;
      recommend.push(
        new Comic({
          id: rid,
          title: this.cleanText(
            titleEl.text || (img && img.attributes["alt"]) || rid,
          ),
          cover: img ? this.absUrl(img.attributes["src"] || "") : "",
        }),
      );
    }

    let updateTime = "";
    for (let s of doc.querySelectorAll(".chapterList .topBar span")) {
      let t = this.cleanText(s.text);
      let um = t.match(/更新时间[：:]\s*(.+)$/);
      if (um) {
        updateTime = um[1].trim();
        break;
      }
    }

    doc.dispose();

    let details = {
      title: title,
      subtitle: authors.join(" / "),
      cover: cover,
      description: description,
      tags: tags,
      chapters: chapters,
      recommend: recommend,
      url: url,
    };
    if (updateTime) details.updateTime = updateTime;
    return new ComicDetails(details);
  }

  // ---------- 阅读 ----------

  async loadEp(comicId, epId) {
    let raw = String(epId == null ? "" : epId).trim();
    let m = raw.match(/(\d+)/);
    if (!m) {
      throw "无效的章节ID";
    }
    let cid = m[1];
    let epUrl = /^https?:\/\//i.test(raw)
      ? raw
      : this.base + "/m" + cid + "/";

    let res = await Network.get(epUrl, this.headers);
    if (res.status !== 200) {
      throw `请求失败: ${res.status}`;
    }
    let html = res.body || "";
    let cidMatch = html.match(/CHAPTER_ID\s*=\s*(\d+)/);
    if (cidMatch) cid = cidMatch[1];

    let apiHeaders = {
      ...this.headers,
      Referer: epUrl,
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    };

    let images = [];
    let seen = {};
    for (let page = 1; page <= 500; page++) {
      let apiUrl = this.base + "/imageshow.ashx?d=" + Date.now();
      let body = "cid=" + cid + "&page=" + page + "&showtype=1&ispre=0";
      let apiRes = await Network.post(apiUrl, apiHeaders, body);
      if (apiRes.status !== 200) {
        if (page === 1) throw `请求失败: ${apiRes.status}`;
        break;
      }
      let text = apiRes.body || "";
      let idx = text.indexOf("chapterimage");
      if (idx < 0) {
        if (page === 1) throw "无法解析章节图片数据";
        break;
      }
      let start = text.indexOf("{", idx);
      let end = text.lastIndexOf("}");
      if (start < 0 || end < start) {
        if (page === 1) throw "章节图片数据为空";
        break;
      }
      let data;
      try {
        data = JSON.parse(text.substring(start, end + 1));
      } catch (e) {
        if (page === 1) throw "章节图片数据解析失败";
        break;
      }
      if (!data || !Array.isArray(data.Images) || data.Images.length === 0) {
        if (page === 1) throw "章节图片数据为空";
        break;
      }
      let pix = data.ImagePix || "";
      for (let img of data.Images) {
        if (!img) continue;
        let full;
        if (/^https?:\/\//i.test(img)) {
          full = img;
        } else if (pix) {
          full =
            pix.replace(/\/+$/, "") +
            (img.charAt(0) === "/" ? "" : "/") +
            img;
        } else {
          full = this.absUrl(img);
        }
        if (full && !seen[full]) {
          seen[full] = true;
          images.push(full);
        }
      }
      if (data.IsEnd === true) break;
    }

    if (images.length === 0) {
      throw "未找到章节图片";
    }
    return { images: images };
  }

  onImageLoad(url, comicId, epId) {
    return {
      url: url,
      headers: {
        "User-Agent": this.headers["User-Agent"],
        Referer: this.base + "/",
      },
    };
  }

  onThumbnailLoad(url) {
    return {
      headers: {
        "User-Agent": this.headers["User-Agent"],
        Referer: this.base + "/",
      },
    };
  }

  comic = {
    loadInfo: (id) => this.loadInfo(id),
    loadEp: (comicId, epId) => this.loadEp(comicId, epId),
    onImageLoad: (url, comicId, epId) =>
      this.onImageLoad(url, comicId, epId),
    onThumbnailLoad: (url) => this.onThumbnailLoad(url),
    idMatch: "manben\\.com/(mh-[A-Za-z0-9\\-_]+)",
    link: {
      domains: ["manben.com", "www.manben.com"],
      linkToId: (url) => {
        let m = String(url == null ? "" : url).match(
          /(?:https?:\/\/(?:www\.)?manben\.com)?\/(mh-[A-Za-z0-9\-_]+)\/?/i,
        );
        return m ? m[1] : null;
      },
    },
    enableTagsTranslate: false,
  };
}
