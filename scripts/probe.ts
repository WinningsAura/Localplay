async function main() {
  const response = await fetch("https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/memberships/", { headers: { "User-Agent": "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" } });
  const text = (await response.text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<\/t[dh]>/g, " ; ").replace(/<\/(tr|p|h\d|li|table)>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t\r]+/g, " ").replace(/[\w.+-]+@[\w.-]+/g, "[email]");
  const at = text.indexOf("Membership and Drop-in Rates");
  for (const line of text.slice(at, at + 9000).split("\n")) if (line.trim()) console.log("BWG", line.trim());
}
main();
