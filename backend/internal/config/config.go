package config

import (
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	Neo4jURI      string
	Neo4jUser     string
	Neo4jPassword string
	Port          string
	Env           string
}

func Load() *Config {
	_ = godotenv.Load()

	cfg := &Config{
		Neo4jURI:      getEnv("NEO4J_URI", "bolt://localhost:7687"),
		Neo4jUser:     getEnv("NEO4J_USER", "cognodb"),
		Neo4jPassword: getEnv("NEO4J_PASSWORD", ""),
		Port:          getEnv("PORT", "8080"),
		Env:           getEnv("ENV", "development"),
	}
	return cfg
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}
