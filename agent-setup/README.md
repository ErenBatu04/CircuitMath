# Ajan tanımlarını etkinleştirme

Bu dosyalar Codex 0.174.0-alpha.17 ve resmi standalone TOML biçimi için hazırlanmıştır.
Mevcut sandbox proje .codex klasörüne yazmayı reddetti. Bu nedenle tanımlar henüz otomatik keşif konumunda değildir ve etkin kabul edilmez.

Kullanıcı tarafından Dosya Gezgini ile:
1. agent-setup/config.toml dosyasını proje kökündeki .codex/config.toml konumuna kopyalayın.
2. agent-setup/agents içindeki 12 TOML dosyasını .codex/agents içine kopyalayın.
3. CircuitMath için yeni Codex oturumu açın; özel ajan listesini kontrol edin.
Global .codex klasörünü değiştirmeyin. Mevcut dosya varsa incelemeden üzerine yazmayın.

Ana oturum Project Manager olarak çalışır; project_manager rolü danışman olarak da kullanılabilir.
3 eşzamanlı alt ajan sınırı proje config.toml içindedir. Model ebeveynden miras alınır.
Dosya sahipliği ve delegasyon yasağı AGENTS.md talimatlarıyla uygulanır; ayrı güvenlik izinleri değildir.
Resmi kaynak: https://learn.chatgpt.com/docs/agent-configuration/subagents
