import 'server-only'

type AmapPoi = {
  name?: string
  address?: string | string[]
  cityname?: string
  adname?: string
  location?: string
}

type AmapPlaceResponse = {
  status?: string
  info?: string
  infocode?: string
  pois?: AmapPoi[]
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q')?.trim().slice(0, 100)
  if (!query) {
    return Response.json({ error: '请输入要搜索的地点' }, { status: 400 })
  }

  const amapKey = process.env.AMAP_API_KEY?.trim()
  if (!amapKey) {
    return Response.json(
      { error: '高德地图服务未配置，请在 .env.local 中设置 AMAP_API_KEY' },
      { status: 503 },
    )
  }

  try {
    const url = new URL('https://restapi.amap.com/v3/place/text')
    url.searchParams.set('key', amapKey)
    url.searchParams.set('keywords', query)
    url.searchParams.set('offset', '5')
    url.searchParams.set('page', '1')
    url.searchParams.set('extensions', 'base')

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      throw new Error(`Amap HTTP ${response.status}`)
    }

    const data = (await response.json()) as AmapPlaceResponse
    if (data.status !== '1') {
      return Response.json(
        { error: `高德地点搜索失败: ${data.info || '未知错误'}` },
        { status: 502 },
      )
    }

    const places = (data.pois ?? [])
      .map((poi) => {
        const [lngStr, latStr] = (poi.location ?? '').split(',')
        const lat = Number(latStr)
        const lng = Number(lngStr)
        const address = typeof poi.address === 'string' ? poi.address : ''
        const detail = [poi.cityname, poi.adname, address].filter(Boolean).join(' · ')
        return {
          name: poi.name || query,
          address: detail,
          lat,
          lng,
        }
      })
      .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng))

    return Response.json({ places })
  } catch {
    return Response.json({ error: '高德地点搜索暂时不可用，请稍后重试' }, { status: 502 })
  }
}
