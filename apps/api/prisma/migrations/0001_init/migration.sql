CREATE TABLE "Instrument" (
  "id" SERIAL NOT NULL,
  "symbol" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sector" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Instrument_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DailyPrice" (
  "id" SERIAL NOT NULL,
  "instrumentId" INTEGER NOT NULL,
  "date" DATE NOT NULL,
  "open" DECIMAL(12,2) NOT NULL,
  "high" DECIMAL(12,2) NOT NULL,
  "low" DECIMAL(12,2) NOT NULL,
  "close" DECIMAL(12,2) NOT NULL,
  "volume" BIGINT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyPrice_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Watchlist" (
  "id" SERIAL NOT NULL,
  "instrumentId" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Watchlist_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Instrument_symbol_key" ON "Instrument"("symbol");
CREATE INDEX "DailyPrice_date_idx" ON "DailyPrice"("date");
CREATE UNIQUE INDEX "DailyPrice_instrumentId_date_key" ON "DailyPrice"("instrumentId", "date");
CREATE UNIQUE INDEX "Watchlist_instrumentId_key" ON "Watchlist"("instrumentId");
ALTER TABLE "DailyPrice" ADD CONSTRAINT "DailyPrice_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Watchlist" ADD CONSTRAINT "Watchlist_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Added by hand: the database refuses bad rows even if a program has a bug.
ALTER TABLE "DailyPrice" ADD CONSTRAINT "DailyPrice_values_check" CHECK (
  low > 0 AND volume >= 0 AND high >= GREATEST(open, close, low) AND low <= LEAST(open, close));
