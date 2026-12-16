import artwork from "./assets/edcue.png";

// The square browser icon shares the original PNG and works offline, too.
const logo = new Image();
logo.onload = () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.imageSmoothingQuality = "high";
  context.drawImage(logo, 0, 0, 750, 724, 0, 1, 64, 62);
  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.type = "image/png";
  icon.href = canvas.toDataURL();
  document.head.append(icon);
};
logo.src = artwork;
