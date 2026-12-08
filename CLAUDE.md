# CircuitMath — Claude Code proje talimatı

Bu dosya Claude Code içindir. Ortak koordinasyon ve teknik değişmezler [AGENTS.md](AGENTS.md) içindedir ve aynen geçerlidir:

@AGENTS.md

## Claude Code'a özgü notlar

- Güncel faz, kabul kanıtı ve eksikler: [PROGRESS.md](PROGRESS.md). Kararlar: [DECISIONS.md](DECISIONS.md). Ortak dokümanlar tek bilgi kaynağıdır; Codex ve Claude Code aynı dosyaları kullanır.
- Codex yapılandırması (`.codex/`, `agent-setup/`) silinmez veya taşınmaz. Claude Code kopyaları:
  - Ajanlar: `.claude/agents/` (project-manager, circuit-editor, ui-ux, testing, optimization). Kaynakları `agent-setup/agents/*.toml`.
  - Skill'ler: `.claude/skills/` (project-memory, token-efficiency, ui-design, component-creation, circuit-validation, oscilloscope, math-explanation). Kaynakları `agent-setup/project-skills/`.
  - `code-review` proje Skill'i Claude Code'un yerleşik `/code-review` komutuyla ad çakışması nedeniyle kopyalanmadı; gerektiğinde `agent-setup/project-skills/code-review/SKILL.md` açık yolla okunur.
  - Diğer roller (mathematics, simulation_engine, component, circuit_library, oscilloscope, animation, github) gerektiğinde `agent-setup/agents/<rol>.toml` okunup genel alt ajana aktarılır.
- Aynı anda en fazla 3 alt ajan. Alt ajanlar başka ajan başlatmaz.
- Graphify yalnız geliştirme aracıdır; uygulamanın çalışma zamanı bağımlılığı değildir. Yerel kod grafiği `graphify extract . --code-only` (yerel AST, harici servis/LLM yok) ile üretilir ve `graphify update .` ile güncellenir. Sorgular: `graphify outline <dosya>`, `graphify callers <ad>`, `graphify query "<soru>"`. Sonuçlar gerçek kaynakla doğrulanır. `graphify-out/` Git'e eklenmez.
- Doğrulama: `npm test`, `npm run typecheck`, `npm run build`. Çalıştırılmayan test başarılı raporlanmaz.
- Phase 10 (final doğrulama ve yayın hazırlığı) tamamlandı; commit/push/yayın kullanıcı onayı bekler. GitHub Pages hedefi `https://erenbatu04.github.io/CircuitMath/`, Vite build tabanı `/CircuitMath/`.
- Phase 9 (kaydetme/açma/dışa aktarma/rapor) tamamlandı; Phase 8B kullanıcı kararıyla ertelendi. Yeni faz kullanıcı talimatı olmadan başlatılmaz. Kalıcılık kodu `src/persistence/`, dışa aktarma `src/export/`, rapor `src/report/` içindedir; motor (`src/engine`) bu katmanlardan bağımsızdır ve onlar için değiştirilmez.
- PowerShell ile `${...}` içeren kodda metin değiştirme yapılmaz (şablon dizgisi bozulur); Edit aracı kullanılır.
- Push, yayın, global ayar veya güvenlik ayarı değişikliği kullanıcı onayı olmadan yapılmaz. `.git/index.lock` aktif git süreci kontrol edilmeden silinmez.
