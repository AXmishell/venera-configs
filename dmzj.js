/** @type {import('./_venera_.js')} */

/**
 * 动漫之家 (www.idmzj.com / www.dmzj.com)
 *
 * 使用当前 PC 网页使用的公开 API：
 * - 最近更新: /api/v1/comic1/update_list
 * - 分类检索: /api/v1/comic1/filter
 * - 搜索: /api/v1/comic1/search
 * - 漫画详情: /api/v1/comic1/comic/detail
 * - 章节图片: /api/v1/comic1/chapter/detail
 *
 * 注意：部分网络环境访问 dmzj.com 会被重置连接，可在设置中切换 API 域名。
 */
class DMZJ extends ComicSource {
  name = "动漫之家"

  key = "dmzj"

  version = "1.0.0"

  minAppVersion = "1.6.0"

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/dmzj.js"

  settings = {
    domains: {
      title: "API 域名",
      type: "select",
      options: [
        { value: "https://www.idmzj.com" },
        { value: "https://www.dmzj.com" },
        { value: "https://m.idmzj.com" },
      ],
      default: "https://www.idmzj.com",
    },
  }

  get baseUrl() {
    let value = this.settings.domains.default
    try {
      value = this.loadSetting("domains") || value
    } catch (e) {}
    return String(value).replace(/\/+$/, "")
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.baseUrl + "/",
    }
  }

  get apiParams() {
    return (
      "channel=pc&app_name=dmzj&version=1.0.0&timestamp=" + Date.now() + "&uid="
    )
  }

  fixUrl(url) {
    if (!url) return ""
    let u = String(url).trim()
    if (u.indexOf("//") === 0) return "https:" + u
    if (/^https?:\/\//i.test(u)) return u
    if (u.charAt(0) === "/") return this.baseUrl + u
    return u
  }

  async getJson(path) {
    const url = path.indexOf("http") === 0 ? path : this.baseUrl + path
    const res = await Network.get(url, this.headers)
    if (res.status !== 200) {
      throw `请求失败: HTTP ${res.status}`
    }
    let json
    try {
      json = JSON.parse(res.body)
    } catch (e) {
      throw "接口返回数据解析失败"
    }
    if (json && json.errno !== undefined && json.errno !== 0) {
      throw json.errmsg || `接口错误: ${json.errno}`
    }
    return json
  }

  parseComic(item) {
    if (!item) return null
    const id = item.comic_py || item.comicPy || item.comic_id || item.id
    const title = item.name || item.title || item.comic_name
    if (id == null || !title) return null
    return new Comic({
      id: String(id),
      title: String(title),
      subTitle: item.author_name || item.author || item.last_update_chapter_name || "",
      cover: this.fixUrl(item.cover || item.comic_cover || ""),
      description: item.description || "",
      tags: Array.isArray(item.tag)
        ? item.tag.map((x) => (typeof x === "string" ? x : x && x.tag_name)).filter(Boolean)
        : [],
    })
  }

  parseList(data) {
    const list =
      (data && data.data && (data.data.list || data.data.comic_list)) ||
      (data && (data.list || data.comic_list)) ||
      (Array.isArray(data) ? data : [])
    return list.map((x) => this.parseComic(x)).filter(Boolean)
  }

  explore = [
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => {
        const data = await this.getJson(
          `/api/v1/comic1/update_list?${this.apiParams}&page=${page || 1}&size=20`
        )
        const comics = this.parseList(data)
        const total = data && data.data ? data.data.total : 0
        const size = 20
        return {
          comics: comics,
          maxPage: total ? Math.max(1, Math.ceil(total / size)) : comics.length ? (page || 1) + 1 : page || 1,
        }
      },
    },
    {
      title: "分类推荐",
      type: "multiPageComicList",
      load: async (page) => {
        const data = await this.getJson(
          `/api/v1/comic1/filter?${this.apiParams}&page=${page || 1}&size=20&sortType=0`
        )
        const comics = this.parseList(data)
        const total = data && data.data ? data.data.total : 0
        return {
          comics: comics,
          maxPage: total ? Math.max(1, Math.ceil(total / 20)) : comics.length ? (page || 1) + 1 : page || 1,
        }
      },
    },
  ]

  categories = [{ label: "全部", value: "" }]

  category = {
    title: "动漫之家",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: this.categories.map((x) => x.label),
        itemType: "category",
        categoryParams: this.categories.map((x) => x.value),
      },
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, params, options, page) => {
      const extra = params ? `&theme=${encodeURIComponent(params)}` : ""
      const data = await this.getJson(
        `/api/v1/comic1/filter?${this.apiParams}&page=${page || 1}&size=20&sortType=0${extra}`
      )
      const comics = this.parseList(data)
      const total = data && data.data ? data.data.total : 0
      return {
        comics: comics,
        maxPage: total ? Math.max(1, Math.ceil(total / 20)) : comics.length ? (page || 1) + 1 : page || 1,
      }
    },
  }

  search = {
    load: async (keyword, options, page) => {
      const data = await this.getJson(
        `/api/v1/comic1/search?${this.apiParams}&keyword=${encodeURIComponent(keyword)}&page=${page || 1}`
      )
      const comics = this.parseList(data)
      const total = data && data.data ? data.data.total || 0 : 0
      return {
        comics: comics,
        maxPage: total ? Math.max(1, Math.ceil(total / 20)) : comics.length ? (page || 1) + 1 : page || 1,
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: (url) => ({ headers: this.headers }),

    loadInfo: async (id) => {
      const comicPy = String(id || "").trim()
      if (!comicPy) throw "无效的漫画ID"
      const data = await this.getJson(
        `/api/v1/comic1/comic/detail?${this.apiParams}&comic_py=${encodeURIComponent(comicPy)}`
      )
      const info = (data && data.data && data.data.comicInfo) || {}
      const title = info.title || info.name || comicPy
      const cover = this.fixUrl(info.cover || "")
      const description = info.description || ""
      const tags = {}
      const addTag = (key, value) => {
        if (!value) return
        if (!tags[key]) tags[key] = []
        tags[key].push(String(value))
      }
      addTag("作者", info.author)
      if (Array.isArray(info.tag)) {
        for (const t of info.tag) {
          addTag("标签", typeof t === "string" ? t : t && t.tag_name)
        }
      }
      if (info.status) addTag("状态", info.status === 1 || info.status === "1" ? "连载" : info.status === 2 || info.status === "2" ? "完结" : info.status)

      const chapters = {}
      if (Array.isArray(info.chapterList) && info.chapterList.length) {
        for (let groupIdx = info.chapterList.length - 1; groupIdx >= 0; groupIdx--) {
          const group = info.chapterList[groupIdx]
          const items = (group && group.data) || []
          for (let i = items.length - 1; i >= 0; i--) {
            const ch = items[i]
            if (!ch) continue
            const chapterId = ch.chapter_id || ch.id
            if (chapterId == null) continue
            const name = ch.chapter_title || ch.title || `第${chapterId}话`
            chapters[String(chapterId)] = String(name)
          }
        }
      }

      const recommend = []
      const recList = (data && data.data && (data.data.recommendList || data.data.recommend)) || []
      if (Array.isArray(recList)) {
        for (const r of recList) {
          const c = this.parseComic(r)
          if (c) recommend.push(c)
        }
      }

      return new ComicDetails({
        title: title,
        subtitle: info.author || "",
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        recommend: recommend,
      })
    },

    loadEp: async (comicId, epId) => {
      const comicPy = String(comicId || "").trim()
      const chapterId = String(epId || "").trim()
      if (!comicPy || !chapterId) throw "无效的章节ID"
      const data = await this.getJson(
        `/api/v1/comic1/chapter/detail?${this.apiParams}&comic_id=${encodeURIComponent(
          comicPy
        )}&chapter_id=${encodeURIComponent(chapterId)}`
      )
      const chapterInfo = (data && data.data && data.data.chapterInfo) || {}
      let list =
        chapterInfo.page_url_hd && chapterInfo.page_url_hd.length
          ? chapterInfo.page_url_hd
          : chapterInfo.page_url
      if (typeof list === "string") {
        try {
          list = JSON.parse(list)
        } catch (e) {
          list = list.split(",")
        }
      }
      if (!Array.isArray(list) || !list.length) {
        if (chapterInfo.chapter_id || chapterInfo.chapterId) {
          // 部分情况下接口返回单张图片字段
          if (chapterInfo.page_url) list = [chapterInfo.page_url]
        }
      }
      const images = []
      if (Array.isArray(list)) {
        for (const item of list) {
          if (!item) continue
          const url = typeof item === "string" ? item : item.url || item.src
          if (url) images.push(this.fixUrl(url))
        }
      }
      if (!images.length) throw "未获取到章节图片"
      return { images: images }
    },

    onImageLoad: (url, comicId, epId) => ({ headers: this.headers }),

    link: {
      domains: ["www.dmzj.com", "dmzj.com", "www.idmzj.com", "idmzj.com", "m.idmzj.com"],
      linkToId: (url) => {
        const m = String(url || "").match(/\/(?:info|comic)\/([A-Za-z0-9_]+)/)
        return m ? m[1] : null
      },
    },

    enableTagsTranslate: false,
  }
}
