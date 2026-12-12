import { build } from "esbuild"
import { readFile, writeFile, readdir } from "node:fs/promises"
/** 将所有纹理、字体和渲染器内嵌，允许离线双击游玩。 */
async function bundle() {
  const data = {}
  for (const name of await readdir("assets")) {
    const ext = name.endsWith("webp") ? "image/webp" : "font/woff2"
    data[name.split(".")[0] + (ext === "font/woff2" ? "Font" : "")] =
      "data:" + ext + ";base64," + (await readFile("assets/" + name)).toString("base64")
  }
  const { outputFiles } = await build({
    entryPoints: ["src/main.ts"],
    target: "es2022",
    bundle: true,
    minify: true,
    write: false,
    legalComments: "inline",
  })
  const licenses = []
  for (const file of await readdir("licenses")) {
    licenses.push(await readFile("licenses/" + file, "utf8"))
  }
  const html = (await readFile("src/index.html", "utf8"))
    .replaceAll("@titleFont", data.titleFont)
    .replaceAll("@monoFont", data.monoFont)
    .replace("@poster", data.title)
    .replace("</body>", () => '<script type="text/plain" id="credits">' + licenses.join("\n") + "</script></body>")
  delete data.titleFont
  delete data.monoFont
  delete data.title
  await writeFile(
    "LUECKE.html",
    html.replace(
      "/*@game*/",
      () =>
        "const ART=" + JSON.stringify(data) + ";" + outputFiles[0].text.replaceAll("</script", "<\\/script"),
    ),
  )
}
await bundle()
