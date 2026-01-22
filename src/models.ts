export interface Image {
  src: string;
  alt?: string;
}

export interface Metatags {
  description?: string;
  keywords?: string;
}

export interface Article {
  url: string;
  title: string;
  categories: string[];
  metatags?: Metatags;
  content: string;
  date_published?: string;
  author?: string;
  images?: Image[];
}
