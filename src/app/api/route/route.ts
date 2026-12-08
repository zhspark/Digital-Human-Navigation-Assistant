import 'server-only'

type AmapDirectionStep = {
  polyline?: string
}

type AmapDirectionPath = {
  distance?: string
  duration?: string
  steps?: AmapDirectionStep[]
}

type AmapDirectionResponse = {
  status?: string
  info?: string
  route?: {
    paths?: AmapDirectionPath[]
  }
}

function parseCoordinatePair(raw: string | null): { lng: number; lat: number } | null {
  if (!raw) return null
  const [lngStr, latStr] = raw.split(',')
  const lng = Number(lngStr)
  const lat = Number(latStr)
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return { lng, lat }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = parseCoordinatePair(searchParams.get('origin'))
  const destination = parseCoordinatePair(searchParams.get('destination'))

  if (!origin || !destination) {
    return Response.json({ error: '无效的起点或终点坐标' }, { status: 400 })
  }

  const amapKey = process.env.AMAP_API_KEY?.trim()
  if (!amapKey) {
    return Response.json(
      { error: '高德地图路径规划未配置，请在 .env.local 中设置 AMAP_API_KEY' },
      { status: 503 },
    )
  }

  try {
    const url = new URL('https://restapi.amap.com/v3/direction/driving')
    url.searchParams.set('key', amapKey)
    url.searchParams.set('origin', `${origin.lng.toFixed(6)},${origin.lat.toFixed(6)}`)
    url.searchParams.set('destination', `${destination.lng.toFixed(6)},${destination.lat.toFixed(6)}`)
    url.searchParams.set('extensions', 'base')
    url.searchParams.set('strategy', '0')

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      throw new Error(`Amap route HTTP ${response.status}`)
    }

    const data = (await response.json()) as AmapDirectionResponse
    if (data.status !== '1') {
      return Response.json(
        { error: `高德路径规划失败: ${data.info || '未知错误'}` },
        { status: 502 },
      )
    }

    const firstPath = data.route?.paths?.[0]
    if (!firstPath?.steps?.length) {
      return Response.json({ error: '未找到可用路线' }, { status: 404 })
    }

    const coordinates: Array<[number, number]> = []
    for (const step of firstPath.steps) {
      if (!step.polyline) continue
      for (const pair of step.polyline.split(';')) {
        const [lngStr, latStr] = pair.split(',')
        const lng = Number(lngStr)
        const lat = Number(latStr)
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
        const prev = coordinates[coordinates.length - 1]
        if (!prev || prev[0] !== lng || prev[1] !== lat) {
          coordinates.push([lng, lat])
        }
      }
    }

    if (coordinates.length < 2) {
      return Response.json({ error: '路线坐标解析失败' }, { status: 502 })
    }

    return Response.json({
      geometry: {
        type: 'LineString',
        coordinates,
      },
      distance: Number(firstPath.distance ?? 0),
      duration: Number(firstPath.duration ?? 0),
    })
  } catch {
    return Response.json({ error: '高德路径规划服务暂时不可用' }, { status: 502 })
  }
}
