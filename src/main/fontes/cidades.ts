// Cidades usadas pelo simulador (e como tabela de coordenadas para fontes reais
// que só informam cidade/país). Peso = chance relativa de sair uma venda dali.

export interface Cidade {
  cidade: string
  pais: string
  paisNome: string
  lat: number
  lon: number
  peso: number
}

export const CIDADES: Cidade[] = [
  // Brasil
  { cidade: 'São Paulo', pais: 'BR', paisNome: 'Brasil', lat: -23.55, lon: -46.63, peso: 14 },
  { cidade: 'Rio de Janeiro', pais: 'BR', paisNome: 'Brasil', lat: -22.91, lon: -43.17, peso: 8 },
  { cidade: 'Belo Horizonte', pais: 'BR', paisNome: 'Brasil', lat: -19.92, lon: -43.94, peso: 4 },
  { cidade: 'Curitiba', pais: 'BR', paisNome: 'Brasil', lat: -25.43, lon: -49.27, peso: 3 },
  { cidade: 'Porto Alegre', pais: 'BR', paisNome: 'Brasil', lat: -30.03, lon: -51.23, peso: 3 },
  { cidade: 'Salvador', pais: 'BR', paisNome: 'Brasil', lat: -12.97, lon: -38.5, peso: 3 },
  { cidade: 'Recife', pais: 'BR', paisNome: 'Brasil', lat: -8.05, lon: -34.9, peso: 2 },
  { cidade: 'Fortaleza', pais: 'BR', paisNome: 'Brasil', lat: -3.73, lon: -38.52, peso: 2 },
  { cidade: 'Brasília', pais: 'BR', paisNome: 'Brasil', lat: -15.79, lon: -47.88, peso: 3 },
  { cidade: 'Manaus', pais: 'BR', paisNome: 'Brasil', lat: -3.12, lon: -60.02, peso: 1 },
  { cidade: 'Goiânia', pais: 'BR', paisNome: 'Brasil', lat: -16.69, lon: -49.26, peso: 1.5 },
  // América do Sul / Latina
  { cidade: 'Buenos Aires', pais: 'AR', paisNome: 'Argentina', lat: -34.6, lon: -58.38, peso: 3 },
  { cidade: 'Santiago', pais: 'CL', paisNome: 'Chile', lat: -33.45, lon: -70.67, peso: 2 },
  { cidade: 'Lima', pais: 'PE', paisNome: 'Peru', lat: -12.05, lon: -77.04, peso: 1.5 },
  { cidade: 'Bogotá', pais: 'CO', paisNome: 'Colômbia', lat: 4.71, lon: -74.07, peso: 2 },
  { cidade: 'Montevidéu', pais: 'UY', paisNome: 'Uruguai', lat: -34.9, lon: -56.16, peso: 1 },
  { cidade: 'Cidade do México', pais: 'MX', paisNome: 'México', lat: 19.43, lon: -99.13, peso: 3 },
  // América do Norte
  { cidade: 'Nova York', pais: 'US', paisNome: 'Estados Unidos', lat: 40.71, lon: -74.0, peso: 6 },
  { cidade: 'Miami', pais: 'US', paisNome: 'Estados Unidos', lat: 25.76, lon: -80.19, peso: 4 },
  { cidade: 'Los Angeles', pais: 'US', paisNome: 'Estados Unidos', lat: 34.05, lon: -118.24, peso: 4 },
  { cidade: 'Chicago', pais: 'US', paisNome: 'Estados Unidos', lat: 41.88, lon: -87.63, peso: 2.5 },
  { cidade: 'Austin', pais: 'US', paisNome: 'Estados Unidos', lat: 30.27, lon: -97.74, peso: 1.5 },
  { cidade: 'Seattle', pais: 'US', paisNome: 'Estados Unidos', lat: 47.61, lon: -122.33, peso: 1.5 },
  { cidade: 'Toronto', pais: 'CA', paisNome: 'Canadá', lat: 43.65, lon: -79.38, peso: 2.5 },
  { cidade: 'Vancouver', pais: 'CA', paisNome: 'Canadá', lat: 49.28, lon: -123.12, peso: 1 },
  // Europa
  { cidade: 'Lisboa', pais: 'PT', paisNome: 'Portugal', lat: 38.72, lon: -9.14, peso: 4 },
  { cidade: 'Porto', pais: 'PT', paisNome: 'Portugal', lat: 41.15, lon: -8.61, peso: 2 },
  { cidade: 'Madri', pais: 'ES', paisNome: 'Espanha', lat: 40.42, lon: -3.7, peso: 2.5 },
  { cidade: 'Barcelona', pais: 'ES', paisNome: 'Espanha', lat: 41.39, lon: 2.17, peso: 2 },
  { cidade: 'Paris', pais: 'FR', paisNome: 'França', lat: 48.86, lon: 2.35, peso: 3 },
  { cidade: 'Londres', pais: 'GB', paisNome: 'Reino Unido', lat: 51.51, lon: -0.13, peso: 4 },
  { cidade: 'Dublin', pais: 'IE', paisNome: 'Irlanda', lat: 53.35, lon: -6.26, peso: 1 },
  { cidade: 'Amsterdã', pais: 'NL', paisNome: 'Países Baixos', lat: 52.37, lon: 4.9, peso: 2 },
  { cidade: 'Berlim', pais: 'DE', paisNome: 'Alemanha', lat: 52.52, lon: 13.4, peso: 3 },
  { cidade: 'Munique', pais: 'DE', paisNome: 'Alemanha', lat: 48.14, lon: 11.58, peso: 1.5 },
  { cidade: 'Milão', pais: 'IT', paisNome: 'Itália', lat: 45.46, lon: 9.19, peso: 2 },
  { cidade: 'Roma', pais: 'IT', paisNome: 'Itália', lat: 41.9, lon: 12.5, peso: 1.5 },
  { cidade: 'Zurique', pais: 'CH', paisNome: 'Suíça', lat: 47.38, lon: 8.54, peso: 1 },
  { cidade: 'Bruxelas', pais: 'BE', paisNome: 'Bélgica', lat: 50.85, lon: 4.35, peso: 1 },
  { cidade: 'Estocolmo', pais: 'SE', paisNome: 'Suécia', lat: 59.33, lon: 18.07, peso: 1 },
  { cidade: 'Varsóvia', pais: 'PL', paisNome: 'Polônia', lat: 52.23, lon: 21.01, peso: 1 },
  // África e Oriente Médio
  { cidade: 'Luanda', pais: 'AO', paisNome: 'Angola', lat: -8.84, lon: 13.23, peso: 1 },
  { cidade: 'Maputo', pais: 'MZ', paisNome: 'Moçambique', lat: -25.97, lon: 32.57, peso: 0.6 },
  { cidade: 'Joanesburgo', pais: 'ZA', paisNome: 'África do Sul', lat: -26.2, lon: 28.05, peso: 1 },
  { cidade: 'Lagos', pais: 'NG', paisNome: 'Nigéria', lat: 6.52, lon: 3.38, peso: 0.8 },
  { cidade: 'Cairo', pais: 'EG', paisNome: 'Egito', lat: 30.04, lon: 31.24, peso: 0.6 },
  { cidade: 'Dubai', pais: 'AE', paisNome: 'Emirados Árabes', lat: 25.2, lon: 55.27, peso: 1.5 },
  // Ásia e Oceania
  { cidade: 'Tóquio', pais: 'JP', paisNome: 'Japão', lat: 35.68, lon: 139.69, peso: 2.5 },
  { cidade: 'Seul', pais: 'KR', paisNome: 'Coreia do Sul', lat: 37.57, lon: 126.98, peso: 1.5 },
  { cidade: 'Singapura', pais: 'SG', paisNome: 'Singapura', lat: 1.35, lon: 103.82, peso: 1.5 },
  { cidade: 'Mumbai', pais: 'IN', paisNome: 'Índia', lat: 19.08, lon: 72.88, peso: 1.2 },
  { cidade: 'Bangcoc', pais: 'TH', paisNome: 'Tailândia', lat: 13.76, lon: 100.5, peso: 0.8 },
  { cidade: 'Hong Kong', pais: 'HK', paisNome: 'Hong Kong', lat: 22.32, lon: 114.17, peso: 1 },
  { cidade: 'Sydney', pais: 'AU', paisNome: 'Austrália', lat: -33.87, lon: 151.21, peso: 2 },
  { cidade: 'Melbourne', pais: 'AU', paisNome: 'Austrália', lat: -37.81, lon: 144.96, peso: 1.2 },
  { cidade: 'Auckland', pais: 'NZ', paisNome: 'Nova Zelândia', lat: -36.85, lon: 174.76, peso: 0.6 }
]
