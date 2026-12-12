import alpukat from './alpukat.jpg'
import durian from './durian.jpg'
import kelengkeng from './kelengkeng.jpg'
import mangga from './mangga.jpg'
import nangka from './nangka.jpg'
import pisang from './pisang.jpg'
import rambutan from './rambutan.jpg'
import salak from './salak.jpg'
import padi from './padi.jpg'
import jagung from './jagung.jpg'
import ubiKayu from './ubi-kayu.jpg'
import kacangTanah from './kacang-tanah.jpg'
import ubiJalar from './ubi-jalar.jpg'
import kelapa from './kelapa.jpg'

export const villageCommodities = [
  { name: 'padi', url: padi, source: 'https://drive.google.com/file/d/1OrL9MJY1HJWqtkQna2mKFEVAB0udZDXm/view' },
  { name: 'jagung', url: jagung, source: 'https://drive.google.com/file/d/18sldslufkHs3fRZTmOBVKX23XMfAGp4G/view' },
  { name: 'ubi kayu', url: ubiKayu, source: 'https://drive.google.com/file/d/1M9EHStYSiNAhX_VoQxzcCPeH-5gFuyLU/view' },
  { name: 'kacang tanah', url: kacangTanah, source: 'https://drive.google.com/file/d/1IDFHrTb3llJ1Gkl0X4yui_9uarR8LG-m/view' },
  { name: 'ubi jalar', url: ubiJalar, source: 'https://drive.google.com/file/d/16ZuFjsfBYN8u6F2KJZTMV9EU2F0qPBhj/view' },
  { name: 'kelapa', url: kelapa, source: 'https://drive.google.com/file/d/1GUEbJWQqQ_MOJohe1bZ4H69ugsJUGN2H/view' },
]

export const commodityPhotos: Readonly<Record<string, { url: string; author: string; source: string; license: string; licenseUrl?: string }>> = {
  alpukat: {
    url: alpukat,
    author: 'JJ Harrison',
    source: 'https://commons.wikimedia.org/wiki/File:Avocado_Whole_and_Crossection.jpg',
    license: 'CC BY-SA 2.5',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.5/',
  },
  mangga: {
    url: mangga,
    author: 'Ivar Leidus',
    source: 'https://commons.wikimedia.org/wiki/File:Mango_-_single.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  rambutan: {
    url: rambutan,
    author: 'Rarani',
    source: 'https://commons.wikimedia.org/wiki/File:Ripe_rambutan_fruit_%28Buche%29.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  durian: {
    url: durian,
    author: 'مانفی',
    source: 'https://commons.wikimedia.org/wiki/File:Durian_in_black.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  pisang: {
    url: pisang,
    author: 'Adrian Pingstone',
    source: 'https://commons.wikimedia.org/wiki/File:Banana.arp.750pix.jpg',
    license: 'Public domain',
  },
  kelengkeng: {
    url: kelengkeng,
    author: 'Ivar Leidus',
    source: 'https://commons.wikimedia.org/wiki/File:Longan_fruits_and_seed.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  nangka: {
    url: nangka,
    author: 'Chandana12',
    source: 'https://commons.wikimedia.org/wiki/File:Ripe_jackfruit.jpg',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  salak: {
    url: salak,
    author: 'Dennis Sylvester Hurd',
    source: 'https://commons.wikimedia.org/wiki/File:Indonesian_Salak_Fruit.jpg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
}
