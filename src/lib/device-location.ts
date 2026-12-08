'use client'

import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { wgs84ToGcj02 } from './coord-transform'

export type DeviceLocation = {
  lat: number
  lng: number
}

/**
 * 获取设备当前位置，并将 GPS (WGS-84) 坐标转换为高德地图使用的 GCJ-02 坐标。
 */
export async function getDeviceLocation(): Promise<DeviceLocation> {
  if (Capacitor.isNativePlatform()) {
    const currentPermission = await Geolocation.checkPermissions()
    if (currentPermission.location !== 'granted') {
      const requestedPermission = await Geolocation.requestPermissions({
        permissions: ['location'],
      })
      if (requestedPermission.location !== 'granted') {
        throw new Error('Location permission was not granted')
      }
    }

    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    })
    return wgs84ToGcj02(position.coords.latitude, position.coords.longitude)
  }

  if (!navigator.geolocation) {
    throw new Error('Geolocation is not available in this browser')
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(wgs84ToGcj02(coords.latitude, coords.longitude)),
      reject,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  })
}
