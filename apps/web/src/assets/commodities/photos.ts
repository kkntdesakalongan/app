import alpukat from './alpukat.jpg'
import durian from './durian.jpg'
import kelengkeng from './kelengkeng.jpg'
import mangga from './mangga.jpg'
import nangka from './nangka.jpg'
import pisang from './pisang.jpg'
import rambutan from './rambutan.jpg'
import salak from './salak.jpg'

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
