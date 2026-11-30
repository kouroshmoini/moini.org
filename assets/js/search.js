(() => {
  const dialog = document.getElementById("siteSearch");
  const trigger = document.getElementById("openSearch");
  const input = document.getElementById("searchInput");
  const status = document.getElementById("searchStatus");
  const results = document.getElementById("searchResults");
  if (!dialog?.showModal || !trigger || !input) return;
  const base = document.querySelector('meta[name="site-baseurl"]').content.replace(/\/$/, "");
  const normalize = (value) => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  let returnFocus = trigger;
  let entries;
  let loading = false;
  let failed = false;

  function render() {
    results.replaceChildren();
    if (loading || failed) {
      status.textContent = loading ? "Loading search…" : "Search is unavailable. Reopen to try again.";
      return;
    }
    const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
    if (!entries) return;
    const matches = terms.length === 0 ? entries.slice(0, 6) : entries.flatMap((entry) => {
      const scores = terms.map((term) => entry.titleSearch.includes(term) ? 3 : Number(entry.textSearch.includes(term)));
      if (scores.includes(0)) return [];
      return [{ entry, score: scores.reduce((total, score) => total + score, 0) }];
    }).sort((a, b) => b.score - a.score).slice(0, 10).map(match => match.entry);

    if (!terms.length) status.textContent = "Browse the portfolio";
    else status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? "result" : "results"}` : "No results.";
    for (const entry of matches) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      const label = document.createElement("span");
      const type = document.createElement("small");
      link.href = entry.url;
      label.textContent = entry.title;
      type.textContent = entry.type;
      link.append(label, type);
      item.append(link);
      results.append(item);
    }
  }

  async function openSearch(opener) {
    if (dialog.open) return;
    returnFocus = opener;
    dialog.showModal();
    input.focus({preventScroll: true});
    if (entries || loading) return;
    loading = true;
    failed = false;
    render();
    try {
      const response = await fetch(base + "/assets/search.json");
      if (!response.ok) throw new Error("Search index unavailable");
      entries = (await response.json()).map((entry) => ({
        ...entry,
        titleSearch: normalize(entry.title),
        textSearch: normalize(entry.text)
      }));
    } catch {
      failed = true;
    } finally {
      loading = false;
      render();
    }
  }
  trigger.addEventListener("click", () => openSearch(trigger));
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey) return;
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
    if (document.querySelector("dialog[open]") || event.target.isContentEditable ||
        event.target.closest?.("input, textarea, select, [role='textbox']")) return;
    event.preventDefault();
    openSearch(document.activeElement);
  });
  input.addEventListener("input", render);
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); dialog.close(); return; }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target !== input && !results.contains(event.target)) return;
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const links = Array.from(results.querySelectorAll('a'));
    if (!links.length) return;
    if (event.key === 'Enter') {
      if (event.target === input) { event.preventDefault(); links[0].click(); }
      return;
    }
    event.preventDefault();
    const index = links.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') links[Math.min(index + 1, links.length - 1)].focus();
    else if (index === 0) input.focus();
    else links[index < 0 ? links.length - 1 : index - 1].focus();
  });
  dialog.addEventListener('close', () => requestAnimationFrame(() => {
    if (dialog.open) return;
    const target = returnFocus?.isConnected && returnFocus !== document.body ? returnFocus : trigger;
    target.focus({preventScroll: true});
  }));
  trigger.hidden = false;
})();

