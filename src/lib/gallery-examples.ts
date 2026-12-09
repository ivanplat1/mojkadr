export type GalleryExample = {
  slug: string;
  title: string;
  image: string;
  imagePosition: string;
};

/** One face in several looks, shown in the gallery as a sample of the result. */
export const galleryExamples: GalleryExample[] = [
  {
    slug: "svet-u-okna",
    title: "Свет у окна",
    image: "/images/examples/okno.webp",
    imagePosition: "center 18%",
  },
  {
    slug: "chb-portret",
    title: "Ч/б портрет",
    image: "/images/examples/chb.webp",
    imagePosition: "center 16%",
  },
  {
    slug: "parizhskoe-kafe",
    title: "Парижское кафе",
    image: "/images/examples/kafe.webp",
    imagePosition: "center 20%",
  },
  {
    slug: "vecher-v-gorode",
    title: "Вечер в городе",
    image: "/images/examples/vecher.webp",
    imagePosition: "center 18%",
  },
];
