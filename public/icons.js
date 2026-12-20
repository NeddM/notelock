const paths = {
  star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  pin: "M14 3l7 7-3 1-4 4v4l-9-9h4l4-4zM10 15l-7 7",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  plus: "M5 12h14M12 5v14",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6",
  sort: "M4 6h12M4 11h8M4 16h4M18 10v10m-3-3 3 3 3-3",
  sync: "M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5",
  right: "M9 6l6 6-6 6",
  panel: "M3 4h18v16H3zM9 4v16",
  eye: "M2 12Q12-4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  down: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  trash: "M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7",
  list: "M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13",
  check: "M20 11v9H4V4h11m-7 7 4 4 9-10",
  quote: "M4 6h6v7l-4 5H4l3-6H4zM14 6h6v7l-4 5h-2l3-6h-3z",
  code: "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  link: "M10 14l4-4M7 10l-3 3a5 5 0 0 0 7 7l3-3m-4-10 3-3a5 5 0 0 1 7 7l-3 3",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4",
  close: "M6 6l12 12M18 6 6 18",
};
export function icons() {
  for (const el of document.querySelectorAll("[data-icon]")) {
    el.insertAdjacentHTML(
      "afterbegin",
      `<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[el.dataset.icon]}"/></svg>`,
    );
  }
}
