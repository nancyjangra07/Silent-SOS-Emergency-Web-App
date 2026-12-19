export const getCurrentLocation = () =>
  new Promise((resolve) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) =>
            resolve({
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              acc: p.coords.accuracy,
              t: Date.now(),
            }),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 4000 }
        )
      : resolve(null)
  );
