# CircuitMath ajan–Skill eşleştirmesi

Proje hedef konumu: `.agents/skills/<skill>/SKILL.md`.
İzin engeli nedeniyle mevcut hazırlanmış konum: `agent-setup/project-skills/<skill>/SKILL.md`.
Hedefe kopyalama ve gerçek keşif doğrulanana kadar göreve hazırlanmış dosyanın yolunu açıkça ekle; otomatik kurulu olarak tanıtma.

Ana oturum Project Manager'dır. Özel rol seçilemiyorsa `.codex/agents/<rol>.toml` talimatlarını genel alt ajana aktar; ardından bu tablodan yalnızca görevin gerektirdiği Skill'leri seç. Eşleştirme yönlendirme talimatıdır, TOML üzerinden otomatik Skill yüklenmesi değildir.

| Ajan rolü | Temel Skill'ler | Gerektiğinde |
| --- | --- | --- |
| project_manager / ana koordinatör | project-memory, token-efficiency | code-review, circuit-validation |
| mathematics | circuit-analysis, mna-solver, math-explanation | circuit-validation |
| simulation_engine | mna-solver, circuit-validation | circuit-analysis, code-review |
| component | component-creation | mna-solver, circuit-validation |
| circuit_library | circuit-template | circuit-analysis, circuit-validation |
| circuit_editor | component-creation, ui-design | code-review |
| oscilloscope | oscilloscope | circuit-validation, ui-design |
| animation | ui-design | oscilloscope, circuit-validation |
| ui_ux | ui-design | code-review |
| testing | circuit-validation | circuit-analysis, code-review |
| optimization | token-efficiency, code-review | mna-solver, circuit-validation |
| github | github-deploy | code-review |

Global koordinasyon ve güvenlik kuralları AGENTS.md içinde kalır. Tüm Skill'leri her göreve yükleme. Uzmanlar proje ilerleme dosyasını değiştirmez; sonuçlarını koordinatöre iletir.

Phase 5 notu: dinamik kanal Skill'i `agent-setup/project-skills/oscilloscope/SKILL.md` ve hazırlık aynasında günceldir. `.agents/skills` bu ortamda yoktur. `.codex/agents/oscilloscope.toml` güncellemesi yazma izniyle reddedildi; güncel rol aktarım kaynağı `agent-setup/agents/oscilloscope.toml` dosyasıdır. Sabit CH1/CH2 sayısı eski talimattır; varsayılan iki kanal ve sınırlandırılmamış dinamik liste geçerlidir.

## Manuel yerleştirme

CircuitMath kökünde PowerShell ile çalıştır. Önce mevcut hedefte aynı adlı Skill olup olmadığını kontrol et; varsa birleştirmeden önce içeriğini karşılaştır. Aşağıdaki komutlar yalnızca eksik Skill klasörlerini kopyalar, var olanı ezmez:

```powershell
$projectRoot = (Get-Location).Path  # CircuitMath kök klasöründe çalıştırın
$sourceRoot = Join-Path $projectRoot 'agent-setup\project-skills'
$targetRoot = Join-Path $projectRoot '.agents\skills'
New-Item -ItemType Directory -Path $targetRoot -Force | Out-Null
Get-ChildItem -LiteralPath $sourceRoot -Directory | ForEach-Object {
    $skillTarget = Join-Path $targetRoot $_.Name
    if (Test-Path -LiteralPath $skillTarget) {
        Write-Warning "Mevcut hedef korundu: $skillTarget"
    } else {
        Copy-Item -LiteralPath $_.FullName -Destination $skillTarget -Recurse
    }
}
node .\docs\validate-project-skills.cjs .\.agents\skills
```

Sonrasında Codex Skill seçicisinde `$circuit-analysis` gibi adların göründüğünü kontrol et. CLI/IDE destekliyorsa `/skills` listesini kullan. Liste görünmüyorsa bu dosyayı okumak keşif kanıtı değildir; hazırlanmış dosyaları açık yolla kullan ve otomatik keşfi doğrulanmadı olarak kaydet.

Kaynak: https://developers.openai.com/codex/skills — 2026-12-06 kontrolünde `.agents/skills` proje konumu ve YAML name/description gereksinimleri doğrulandı. Yerel uygulama sürümünün tarama davranışı ayrıca gözlenmelidir.
