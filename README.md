# Taurinos-App

Aplicativo de gestão pecuária voltado para **Bovinos** e **Ovinos**, com mapeamento de áreas, cálculo de lotação (**UA/ha**), estimativa de bebedouros, divisão de piquetes e registo/diagnóstico de animais.

## Estrutura do Projeto

- **`App.js`**: interface principal, marcação de pontos no mapa/GPS, cálculo de cerca (convencional e elétrica), divisão de piquetes (retangular, trapézio e irregular/pizza) e resumo de **UA/ha** e bebedouros.
- **`geometria.js`**: conversão de coordenadas geográficas para metros, cálculo de área e perímetro, estimativa de erro de área, deteção de lados cruzados e filtragem de leituras GPS.
- **`cadastroanimais.js`**: cadastro de animais por espécie (`Bovinos` com base de **450 kg** e `Ovinos` com base de **50 kg**), seleção de raças/diagnósticos e guia visual de passagem.

## Regras de Espécie e Lotação

- **1 UA (Unidade Animal)** = `450 kg`.
- **Bovinos**: peso médio padrão de `450 kg` (ajustável em passos de `±50 kg`).
- **Ovinos**: peso médio padrão de `50 kg` (ajustável em passos de `±5 kg`).

## Próximos Passos

- Validar fluxos em ambiente de pré-visualização / teste.
- Estruturar armazenamento local offline para operação na propriedade com sincronização em nuvem (Google Drive / OneDrive).

