/** @type {import('./_venera_.js')} */

/**
 * 哔哩哔哩漫画 (manga.bilibili.com)
 *
 * 列表/分类/详情优先解析移动端 SSR 页面中的 vike_pageContext JSON；
 * 搜索与章节图片接口使用站点的 /twirp/comic.v1.Comic/* 接口。
 * 注意：B 站部分接口存在风控签名（ultra_sign）与付费/登录限制，
 * 非免费章节或触发风控时可能无法直接读取。
 */
class BilibiliManga extends ComicSource {
  name = "哔哩哔哩漫画"

  key = "bilibili_manga"

  version = "1.0.0"

  minAppVersion = "1.6.0"

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/bilibili_manga.js"

  base = "https://manga.bilibili.com"

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
      "Accept":
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.base + "/m",
    }
  }

  get apiHeaders() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "zh-CN,zh;q=0.9",
      "Content-Type": "application/json",
      "Origin": this.base,
      "Referer": this.base + "/",
      "x-bili-data-sn": "1E74C20E5720FBF3BB351965D7A9DFC1",
    }
  }

  get imageHeaders() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Referer: this.base + "/",
    }
  }

  fixUrl(url) {
    if (!url) return ""
    let u = String(url).trim()
    if (u.indexOf("//") === 0) return "https:" + u
    return u
  }

  async getText(path) {
    const url = path.indexOf("http") === 0 ? path : this.base + path
    const res = await Network.get(url, this.headers)
    if (res.status !== 200) {
      throw `请求失败: HTTP ${res.status}`
    }
    return res.body
  }

  parsePageData(body) {
    const match = body.match(
      /<script id="vike_pageContext" type="application\/json">([\s\S]*?)<\/script>/
    )
    if (!match) return null
    try {
      return JSON.parse(match[1])
    } catch (e) {
      return null
    }
  }

  parseComic(item) {
    if (!item) return null
    const id = item.season_id || item.comic_id || item.id
    const title = item.title
    if (id == null || !title) return null
    const cover =
      item.vertical_cover || item.verticalCover || item.horizontal_cover || item.square_cover || ""
    const authorRaw = item.author_name || item.authorName || item.author || ""
    const author = Array.isArray(authorRaw) ? authorRaw.join(" / ") : String(authorRaw || "")
    const styleNames = Array.isArray(item.styles)
      ? item.styles
          .map((s) => (typeof s === "string" ? s : s && (s.name || s.style_name)))
          .filter(Boolean)
      : Array.isArray(item.tags)
        ? item.tags.map((s) => (typeof s === "string" ? s : s && s.name)).filter(Boolean)
        : []
    return new Comic({
      id: String(id),
      title: String(title),
      subTitle: author,
      cover: this.fixUrl(cover),
      tags: styleNames,
      description: item.introduction || item.description || "",
    })
  }

  async loadClassify(stylesId, page) {
    const sid = stylesId || "-1"
    const body = await this.getText(
      `/m/classify?status=-1&areas=-1&styles=${encodeURIComponent(sid)}&orders=0&prices=-1&special=0`
    )
    const pageData = this.parsePageData(body)
    const list =
      (pageData && pageData.data && pageData.data.firstDataList) || []
    const comics = list.map((x) => this.parseComic(x)).filter(Boolean)
    return { comics: comics, maxPage: 1 }
  }

  async loadRanking(type) {
    const suffix = type ? "/" + type : ""
    const body = await this.getText("/m/ranking" + suffix)
    const pageData = this.parsePageData(body)
    const list = (pageData && pageData.data && pageData.data.dataList) || []
    const comics = list.map((x) => this.parseComic(x)).filter(Boolean)
    return { comics: comics, maxPage: 1 }
  }

  explore = [
    {
      title: "热门推荐",
      type: "multiPageComicList",
      load: async (page) => this.loadClassify("999", page),
    },
    {
      title: "人气排行",
      type: "multiPageComicList",
      load: async (page) => this.loadRanking("renqi"),
    },
    {
      title: "新作排行",
      type: "multiPageComicList",
      load: async (page) => this.loadRanking("ninnki"),
    },
    {
      title: "免费排行",
      type: "multiPageComicList",
      load: async (page) => this.loadRanking("muryou"),
    },
  ]

  categoryStyles = [
    { label: "全部", value: "-1" },
    { label: "热血", value: "999" },
    { label: "古风", value: "997" },
    { label: "玄幻", value: "1016" },
    { label: "奇幻", value: "998" },
    { label: "悬疑", value: "1023" },
    { label: "都市", value: "1002" },
    { label: "历史", value: "1096" },
    { label: "武侠仙侠", value: "1092" },
    { label: "游戏竞技", value: "1088" },
    { label: "悬疑灵异", value: "1081" },
    { label: "架空", value: "1063" },
    { label: "青春", value: "1060" },
    { label: "西幻", value: "1054" },
    { label: "现代", value: "1048" },
    { label: "正能量", value: "1028" },
    { label: "科幻", value: "1015" },
  ]

  category = {
    title: this.name,
    parts: [
      {
        name: "类型",
        type: "fixed",
        categories: this.categoryStyles.map((x) => x.label),
        itemType: "category",
        categoryParams: this.categoryStyles.map((x) => x.value),
      },
    ],
    enableRankingPage: true,
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      return await this.loadClassify(param, page)
    },
    optionList: [],
  }

  search = {
    load: async (keyword, options, page) => {
      const url = `${this.base}/twirp/comic.v1.Comic/Search?device=pc&platform=web&nov=27&a=810`
      const res = await Network.post(
        url,
        this.apiHeaders,
        JSON.stringify({
          key_word: keyword,
          page_num: page || 1,
          page_size: 10,
        })
      )
      if (res.status !== 200) {
        throw `搜索请求失败: HTTP ${res.status}`
      }
      let json
      try {
        json = JSON.parse(res.body)
      } catch (e) {
        throw "搜索接口返回数据解析失败"
      }
      if (json.code !== 0) {
        throw json.msg || `搜索接口返回错误: ${json.code}`
      }
      const data = json.data || {}
      const list = data.list || data.comic_list || []
      const comics = []
      for (const item of list) {
        const c = this.parseComic({
          ...item,
          season_id: item.id || item.season_id,
          vertical_cover: item.vertical_cover || item.verticalCover,
          author_name: item.author_name || item.authorName,
        })
        if (c) comics.push(c)
      }
      const total = Number(data.total_num || data.totalNum || 0)
      return {
        comics: comics,
        maxPage: total ? Math.max(1, Math.ceil(total / 10)) : comics.length ? (page || 1) + 1 : page || 1,
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: (url) => ({ headers: this.imageHeaders }),

    loadInfo: async (id) => {
      const comicId = String(id || "").trim()
      if (!comicId) throw "无效的漫画ID"
      const body = await this.getText(`/m/detail/mc${encodeURIComponent(comicId)}`)
      const pageData = this.parsePageData(body)
      if (!pageData || !pageData.data) {
        throw "漫画详情数据解析失败"
      }
      const season = pageData.data.seasonData || {}
      const title = season.title || comicId
      const cover = this.fixUrl(season.vertical_cover || season.horizontal_cover || "")
      const description = season.introduction || pageData.data.description || ""
      const tags = {}
      const authors = []
      if (Array.isArray(season.authors)) {
        for (const a of season.authors) {
          if (a && (a.name || a.author_name)) authors.push(String(a.name || a.author_name))
        }
      }
      if (!authors.length && season.author_name) {
        authors.push(String(season.author_name))
      }
      if (authors.length) tags["作者"] = authors
      const styles = Array.isArray(season.styles)
        ? season.styles
        : Array.isArray(season.styles2)
          ? season.styles2
          : []
      tags["类型"] = styles
        .map((s) => (typeof s === "string" ? s : s && (s.name || s.style_name)))
        .filter(Boolean)
      tags["状态"] = [season.is_finish || season.is_finish === 1 ? "已完结" : "连载中"]

      const chapters = {}
      const epList = Array.isArray(season.ep_list) ? season.ep_list.slice() : []
      epList.sort((a, b) => Number((a && a.ord) || 0) - Number((b && b.ord) || 0))
      for (const ep of epList) {
        if (!ep || ep.id == null) continue
        let name = ep.short_title || ep.title || `第${ep.ord || ""}话`
        name = String(name)
        if (ep.is_locked) name += "（需购买）"
        else if (ep.pay_mode && ep.pay_mode !== 0 && !ep.is_in_free) name += "（可能付费）"
        chapters[String(ep.id)] = name
      }
      if (!Object.keys(chapters).length) {
        throw "未获取到章节列表"
      }

      const recommend = []
      const recList = pageData.data.recommendList || []
      if (Array.isArray(recList)) {
        for (const r of recList) {
          const c = this.parseComic(r)
          if (c) recommend.push(c)
        }
      }

      return new ComicDetails({
        title: title,
        subtitle: authors.join(" / "),
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        recommend: recommend,
      })
    },

    loadEp: async (comicId, epId) => {
      const episodeId = String(epId || "").trim()
      if (!episodeId) throw "无效的章节ID"
      const url = `${this.base}/twirp/comic.v1.Comic/GetImageIndex?device=pc&platform=web&nov=27&a=810`
      const res = await Network.post(
        url,
        this.apiHeaders,
        JSON.stringify({ ep_id: Number(episodeId) })
      )
      if (res.status !== 200) {
        throw `章节请求失败: HTTP ${res.status}`
      }
      let json
      try {
        json = JSON.parse(res.body)
      } catch (e) {
        throw "章节接口返回数据解析失败"
      }
      if (json.code === 1) {
        throw "该章节需要购买或属于付费/限免内容"
      }
      if (json.code !== 0) {
        throw json.msg || `获取章节图片失败: ${json.code}`
      }
      const data = json.data || {}
      const indexList = Array.isArray(data.images) ? data.images : []
      if (!indexList.length) throw "章节图片为空"
      const rawPaths = indexList
        .map((item) => (typeof item === "string" ? item : item && item.path))
        .filter(Boolean)
        .map((p) => this.fixUrl(p))
      if (!rawPaths.length) throw "章节图片为空"

      // 尝试换取带 token 的图片地址；失败时回退到原始地址
      let images = rawPaths
      try {
        const urlsParam = JSON.stringify(rawPaths)
        const tokenRes = await Network.post(
          `${this.base}/twirp/comic.v1.Comic/ImageToken?device=pc&platform=web&nov=27&a=810`,
          this.apiHeaders,
          JSON.stringify({ urls: urlsParam, m1: "" })
        )
        if (tokenRes.status === 200) {
          const tokenJson = JSON.parse(tokenRes.body)
          if (tokenJson.code === 0 && Array.isArray(tokenJson.data)) {
            const tokenImages = tokenJson.data
              .map((item) => item && (item.complete_url || item.url))
              .filter(Boolean)
            if (tokenImages.length === rawPaths.length) {
              images = tokenImages.map((u) => this.fixUrl(u))
            }
          }
        }
      } catch (e) {}

      return { images: images }
    },

    onImageLoad: (url, comicId, epId) => ({ headers: this.imageHeaders }),

    link: {
      domains: [
        "manga.bilibili.com",
        "www.manga.bilibili.com",
        "m.bilibili.com",
      ],
      linkToId: (url) => {
        const s = String(url || "")
        let m = s.match(/\/detail\/mc(\d+)/)
        if (m) return m[1]
        m = s.match(/comic_id=(\d+)/)
        if (m) return m[1]
        m = s.match(/\/mc(\d+)/)
        return m ? m[1] : null
      },
    },

    enableTagsTranslate: false,
  }
}
