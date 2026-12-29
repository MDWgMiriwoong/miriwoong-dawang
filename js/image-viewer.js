export function createImageViewer() {
  const dialog = document.getElementById("viewer-dialog");
  const image = document.getElementById("viewer-image");
  const closeBtn = document.getElementById("viewer-close");

  function close() {
    dialog.close();
    image.removeAttribute("src");
    image.alt = "";
  }

  closeBtn.addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
    }
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });

  return {
    open(url, altText) {
      image.src = url;
      image.alt = altText || "Enlarged photograph";
      dialog.showModal();
      closeBtn.focus();
    },
    close,
  };
}
