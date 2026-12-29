export const stocks = [
  ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['NVDA', 'NVIDIA'], ['AMZN', 'Amazon'],
  ['GOOG', 'Alphabet C'], ['GOOGL', 'Alphabet A'], ['TSLA', 'Tesla'], ['AMD', 'AMD'],
  ['META', 'Meta Platforms'], ['NFLX', 'Netflix'], ['INTC', 'Intel'], ['MU', 'Micron'],
  ['AVGO', 'Broadcom'], ['COST', 'Costco'], ['QCOM', 'Qualcomm'], ['CSCO', 'Cisco'],
  ['ADBE', 'Adobe'], ['AMAT', 'Applied Materials'], ['PLTR', 'Palantir'], ['WMT', 'Walmart'],
  ['IBM', 'IBM', 'NYSE'], ['JPM', 'JPMorgan Chase', 'NYSE'], ['V', 'Visa', 'NYSE'],
  ['DIS', 'Disney', 'NYSE'], ['KO', 'Coca-Cola', 'NYSE'], ['SPY', 'SPDR S&P 500', 'AMEX'],
  ['QQQ', 'Invesco QQQ'], ['IWM', 'iShares Russell 2000', 'AMEX'], ['VOO', 'Vanguard S&P 500', 'AMEX'],
].map(([symbol, name, exchange = 'NASDAQ']) => ({ symbol, name, exchange }));
