export type GalleryExample = {
  slug: string;
  title: string;
  image: string;
  imagePosition: string;
};

/** Two trial frames shown in an empty gallery, as a guest would see them. */
export const galleryExamples: GalleryExample[] = [
  {
    slug: "svet-u-okna",
    title: "Свет у окна",
    image: "/images/examples/okno.webp",
    imagePosition: "center 18%",
  },
  {
    slug: "vecher-v-gorode",
    title: "Вечер в городе",
    image: "/images/examples/vecher.webp",
    imagePosition: "center 18%",
  },
];
