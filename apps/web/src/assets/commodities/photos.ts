import alpukat from './alpukat.jpg'
import durian from './durian.jpg'
import jagung from './jagung.jpg'
import kakao from './kakao.jpg'
import kapuk from './kapuk.jpg'
import kelapa from './kelapa.jpg'
import kelengkeng from './kelengkeng.jpg'
import kopi from './kopi.jpg'
import mangga from './mangga.jpg'
import nangka from './nangka.jpg'
import padi from './padi.jpg'
import pisang from './pisang.jpg'
import rambutan from './rambutan.jpg'
import salak from './salak.jpg'
import singkong from './singkong.jpg'

export interface CommodityPhoto {
  url: string
  source: string
}

export const commodityPhotos: Readonly<Record<string, CommodityPhoto>> = {
  alpukat: { url: alpukat, source: 'https://drive.google.com/file/d/1xeiVjGJn8k9q0kd_qUtrmuZPJIODXpam/view' },
  mangga: { url: mangga, source: 'https://drive.google.com/file/d/1YkN-tcA1k9a5bT5e7BxfDLxZDQUDNI_7/view' },
  rambutan: { url: rambutan, source: 'https://drive.google.com/file/d/1aFZu_uUmTbXSX61nNltY1mRJptah6mNu/view' },
  durian: { url: durian, source: 'https://drive.google.com/file/d/1KmQAiRsb5ubzMumfExQuSakZgNHODwCe/view' },
  pisang: { url: pisang, source: 'https://drive.google.com/file/d/1OSUExwiZS2PnGZoi6GnmN8McSSQOpgVe/view' },
  kelengkeng: { url: kelengkeng, source: 'https://drive.google.com/file/d/1RqqDdUCqujMWVHkz9iGaX8WxO8kOF2Rk/view' },
  nangka: { url: nangka, source: 'https://drive.google.com/file/d/1hGZ3tChn6NoXypa6IkD-IJWgv5mPWAEo/view' },
  salak: { url: salak, source: 'https://drive.google.com/file/d/1TEH0uFvxnr3zlSCZqxSzH1JwMuUmiIKn/view' },
  padi: { url: padi, source: 'https://drive.google.com/file/d/1RoNAhN44L1zsDazw4nOoCd-zbc4teleb/view' },
  jagung: { url: jagung, source: 'https://drive.google.com/file/d/1YUDskJjF9cw4UDi5-IqgXBDLYf99KY74/view' },
  singkong: { url: singkong, source: 'https://drive.google.com/file/d/1jdC_zsMDEJaFK4iZosXyq5QXhAZyqt3i/view' },
  kelapa: { url: kelapa, source: 'https://drive.google.com/file/d/15TzW4OZtjZvYFalpceF2LJHNq6yBL_mR/view' },
  kopi: { url: kopi, source: 'https://drive.google.com/file/d/1qUVmo5Cq1BweUsFmQvZYm-H24HHmFtJr/view' },
  kapuk: { url: kapuk, source: 'https://drive.google.com/file/d/1K1nszrfmZWBaVda5kgcGCHYtEWcQr7bF/view' },
  kakao: { url: kakao, source: 'https://drive.google.com/file/d/1xdi4KwTJ3Xq4-0n1yZis9wyerFr5GB8A/view' },
}

export const villageCommodities = (['padi', 'jagung', 'singkong', 'kelapa', 'kopi', 'kapuk', 'kakao'] as const).map((name) => ({
  name,
  ...commodityPhotos[name],
}))
