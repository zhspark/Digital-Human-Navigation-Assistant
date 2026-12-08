import 'server-only'

type RequestBody = {
  prompt?: unknown
  personality?: unknown
  location?: { lat?: unknown; lng?: unknown }
}

type AmapRegeoResponse = {
  status?: string
  regeocode?: {
    formatted_address?: string
    addressComponent?: {
      city?: string | string[]
      district?: string | string[]
      adcode?: string
    }
  }
}

type AmapWeatherResponse = {
  status?: string
  lives?: Array<{
    city?: string
    weather?: string
    temperature?: string
    winddirection?: string
    windpower?: string
    humidity?: string
  }>
}

type AmapAroundResponse = {
  status?: string
  pois?: Array<{
    name?: string
    distance?: string
    type?: string
  }>
}

function isWeatherQuery(text: string): boolean {
  return (
    text.includes('weather') ||
    text.includes('temperature') ||
    text.includes('天气') ||
    text.includes('气温') ||
    text.includes('温度') ||
    text.includes('下雨')
  )
}

function isNearbyQuery(text: string): boolean {
  return (
    text.includes('nearby') ||
    text.includes('attraction') ||
    text.includes('附近') ||
    text.includes('景点') ||
    text.includes('周边')
  )
}

function isLocationQuery(text: string): boolean {
  return (
    text.includes('where') ||
    text.includes('location') ||
    text.includes('在哪') ||
    text.includes('位置') ||
    text.includes('哪里')
  )
}

function containsChinese(text: string): boolean {
  return /[\u4e00-\u9fa5]/.test(text)
}

export async function POST(request: Request) {
  let body: RequestBody
  try {
    body = (await request.json()) as RequestBody
  } catch {
    return Response.json({ error: 'Invalid request format' }, { status: 400 })
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 500) : ''
  const normalizedPrompt = prompt.toLowerCase()
  const lat = typeof body.location?.lat === 'number' ? body.location.lat : null
  const lng = typeof body.location?.lng === 'number' ? body.location.lng : null
  const personality = ['Energetic', 'Gentle', 'Professional'].includes(String(body.personality))
    ? String(body.personality)
    : 'Energetic'

  if (!prompt) {
    return Response.json({ error: '请输入问题' }, { status: 400 })
  }

  const amapKey = process.env.AMAP_API_KEY?.trim()
  let liveContext = ''
  let fallbackAddress = ''
  let fallbackTemp = ''
  let fallbackWeatherDesc = ''
  let fallbackNearby: string[] = []

  if (lat !== null && lng !== null) {
    try {
      const wantWeather = isWeatherQuery(normalizedPrompt)
      const wantNearby = isNearbyQuery(normalizedPrompt)
      const wantLocation = isLocationQuery(normalizedPrompt)

      if (amapKey && (wantWeather || wantNearby || wantLocation)) {
        const regeoUrl = new URL('https://restapi.amap.com/v3/geocode/regeo')
        regeoUrl.searchParams.set('key', amapKey)
        regeoUrl.searchParams.set('location', `${lng.toFixed(6)},${lat.toFixed(6)}`)
        regeoUrl.searchParams.set('extensions', 'base')

        const regeoRes = await fetch(regeoUrl.toString(), { signal: AbortSignal.timeout(5000) })
        const regeoData = (await regeoRes.json()) as AmapRegeoResponse

        if (regeoData.status === '1' && regeoData.regeocode) {
          fallbackAddress = regeoData.regeocode.formatted_address || ''
          const adcode = regeoData.regeocode.addressComponent?.adcode

          if (wantLocation && fallbackAddress) {
            liveContext += `当前位置（高德逆地理编码）：${fallbackAddress}。\n`
          }

          if (wantWeather && adcode) {
            const weatherUrl = new URL('https://restapi.amap.com/v3/weather/weatherInfo')
            weatherUrl.searchParams.set('key', amapKey)
            weatherUrl.searchParams.set('city', adcode)
            weatherUrl.searchParams.set('extensions', 'base')

            const weatherRes = await fetch(weatherUrl.toString(), {
              signal: AbortSignal.timeout(5000),
            })
            const weatherData = (await weatherRes.json()) as AmapWeatherResponse
            const live = weatherData.status === '1' ? weatherData.lives?.[0] : undefined
            if (live) {
              fallbackTemp = live.temperature || ''
              fallbackWeatherDesc = live.weather || ''
              liveContext += `实时天气（高德天气）：城市=${live.city}，天气=${live.weather}，温度=${live.temperature}°C，风向=${live.winddirection}风${live.windpower}级，湿度=${live.humidity}%。\n`
            }
          }

          if (wantNearby) {
            const aroundUrl = new URL('https://restapi.amap.com/v3/place/around')
            aroundUrl.searchParams.set('key', amapKey)
            aroundUrl.searchParams.set('location', `${lng.toFixed(6)},${lat.toFixed(6)}`)
            aroundUrl.searchParams.set('keywords', '景点|公园|博物馆|商圈')
            aroundUrl.searchParams.set('radius', '3000')
            aroundUrl.searchParams.set('offset', '5')

            const aroundRes = await fetch(aroundUrl.toString(), {
              signal: AbortSignal.timeout(5000),
            })
            const aroundData = (await aroundRes.json()) as AmapAroundResponse
            if (aroundData.status === '1' && aroundData.pois?.length) {
              fallbackNearby = aroundData.pois
                .map((poi) => (poi.name ? `${poi.name}(${poi.distance ?? '?'}m)` : ''))
                .filter(Boolean)
              liveContext += `附近地点（高德周边搜索）：${fallbackNearby.join('、')}。\n`
            }
          }
        }
      }

      if (wantWeather && !fallbackTemp) {
        const weatherResponse = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`,
          { signal: AbortSignal.timeout(5000) },
        )
        const weather = await weatherResponse.json()
        const currentTemp = weather?.current?.temperature_2m
        if (currentTemp !== undefined) {
          fallbackTemp = String(currentTemp)
          liveContext += `Live weather data: ${JSON.stringify(weather.current ?? {})}\n`
        }
      }

      if (!liveContext) {
        liveContext = `Device coordinates (GCJ-02): latitude ${lat.toFixed(4)}, longitude ${lng.toFixed(4)}`
      }
    } catch {
      liveContext = `Device coordinates (GCJ-02): latitude ${lat.toFixed(4)}, longitude ${lng.toFixed(4)}`
    }
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim()
  if (!apiKey) {
    return Response.json(
      { error: 'DeepSeek API 未配置，请在 .env.local 中设置 DEEPSEEK_API_KEY' },
      { status: 503 },
    )
  }

  const baseUrl = (process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(
    /\/+$/,
    '',
  )
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat'

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        max_tokens: 240,
        messages: [
          {
            role: 'system',
            content: `You are V, a cute digital companion in a mobile navigation app. Your current personality is ${personality}. Reply in the same language the user used (Chinese if the user writes in Chinese, English if the user writes in English), concisely and warmly in under 80 words. Prioritize safety in navigation advice and never invent live locations or weather.`,
          },
          { role: 'user', content: `${liveContext}\nUser question: ${prompt}` },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    })
    const data = await response.json()
    if (!response.ok) {
      throw new Error(data?.error?.message || 'DeepSeek request failed')
    }
    const reply = data.choices?.[0]?.message?.content
    if (typeof reply !== 'string') throw new Error('Invalid response')
    return Response.json({ reply })
  } catch {
    const zh = containsChinese(prompt)
    let reply = zh
      ? '网络有点忙，不过我一直都在。你可以搜索目的地，或切到地图页看看周边。'
      : "The network is a little busy, but I'm still here. Try searching for a destination or open the map to explore nearby."

    if (isWeatherQuery(normalizedPrompt)) {
      if (fallbackTemp) {
        reply = zh
          ? `当前${fallbackWeatherDesc ? `天气${fallbackWeatherDesc}，` : ''}气温约 ${fallbackTemp}°C，出门注意合理增减衣物。`
          : `It is about ${fallbackTemp}°C${fallbackWeatherDesc ? ` (${fallbackWeatherDesc})` : ''} at your current location.`
      } else {
        reply = zh
          ? '暂时没获取到实时天气，请稍后再试。'
          : "I couldn't retrieve live weather just now. Please try again in a moment."
      }
    } else if (isLocationQuery(normalizedPrompt)) {
      reply = fallbackAddress
        ? zh
          ? `你目前在「${fallbackAddress}」附近，需要帮你规划路线吗？`
          : `You are near ${fallbackAddress}. Would you like help finding a destination?`
        : zh
          ? '定位已就绪，打开地图页即可查看周边位置。'
          : 'Your location is ready. Open the map to see the area around you.'
    } else if (isNearbyQuery(normalizedPrompt)) {
      reply = fallbackNearby.length
        ? zh
          ? `附近有：${fallbackNearby.slice(0, 3).join('、')}，点击地图即可查看。`
          : `Nearby places: ${fallbackNearby.slice(0, 3).join(', ')}.`
        : zh
          ? '打开地图页并点击指南针，即可探索周边景点并规划路线。'
          : 'Open the map and tap the compass to explore nearby attractions and plan a route.'
    }
    return Response.json({ reply, fallback: true })
  }
}
