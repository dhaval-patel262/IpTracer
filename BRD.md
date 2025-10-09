# Business Requirements Document (BRD)
## IpTracer

### 1. Executive Summary
An automated IP geolocation lookup service that downloads MaxMind's GeoLite2 database, stores the data in Redis for fast retrieval, and exposes a REST API endpoint for IP address lookups.

### 2. Business Objectives
- Provide fast, reliable IP geolocation data lookup capabilities
- Minimize external API dependencies by maintaining local database
- Ensure low-latency responses using in-memory Redis cache
- Support scalable architecture for high-volume IP lookups

### 3. Scope

#### 3.1 In Scope
- Download and parse MaxMind GeoLite2 database (City/Country)
- Store IP geolocation data in Redis
- REST API endpoint for IP address lookups
- Automatic database updates/refresh mechanism
- Error handling and logging
- Configuration management
- Health check endpoints

#### 3.2 Out of Scope
- Premium MaxMind databases (GeoIP2)
- Historical IP lookup data
- User authentication/authorization (initial version)
- Rate limiting (initial version)
- Analytics and reporting dashboard

### 4. Functional Requirements

#### 4.1 Database Management
**FR-1: Download MaxMind GeoLite2 Database**
- System shall download GeoLite2-City.mmdb from MaxMind
- Require MaxMind license key for authentication
- Support automatic retry on download failure
- Validate downloaded file integrity

**FR-2: Parse MaxMind Database**
- Extract IP range and geolocation data from MMDB format
- Parse country, city, latitude, longitude, timezone, and postal code
- Handle IPv4 and IPv6 addresses

**FR-3: Store Data in Redis**
- Store IP ranges with associated geolocation data
- Use efficient data structure (Hash/Sorted Sets) for range queries
- Implement TTL for data expiry
- Support database refresh without downtime

**FR-4: Database Update Mechanism**
- Manual trigger for database download and refresh
- Optional: Scheduled automatic updates (weekly/monthly)
- Preserve existing data during update process
- Rollback capability if update fails

#### 4.2 API Endpoints

**FR-5: IP Lookup Endpoint**
```
GET /api/lookup?ip={ip_address}
```
- Accept IPv4 and IPv6 addresses
- Return geolocation data in JSON format
- Response time < 50ms (95th percentile)
- Handle invalid IP format with proper error message

**FR-6: Response Format**
```json
{
  "ip": "8.8.8.8",
  "country": "United States",
  "country_code": "US",
  "city": "Mountain View",
  "region": "California",
  "latitude": 37.386,
  "longitude": -122.0838,
  "timezone": "America/Los_Angeles",
  "postal_code": "94035"
}
```

**FR-7: Health Check Endpoint**
```
GET /health
```
- Return service status (Redis connection, database loaded)
- Include timestamp of last database update

**FR-8: Database Refresh Endpoint**
```
POST /api/refresh
```
- Trigger manual database download and refresh
- Return status of refresh operation

#### 4.3 Error Handling

**FR-9: Error Responses**
- 400 Bad Request: Invalid IP address format
- 404 Not Found: IP address not found in database
- 500 Internal Server Error: System errors
- 503 Service Unavailable: Redis connection failure

### 5. Non-Functional Requirements

#### 5.1 Performance
- API response time: < 50ms (95th percentile)
- Support minimum 1000 requests per second
- Redis memory usage optimization

#### 5.2 Reliability
- Service uptime: 99.9%
- Database update with zero downtime
- Automatic reconnection to Redis on failure

#### 5.3 Scalability
- Horizontal scaling support
- Stateless API design
- Redis cluster support

#### 5.4 Security
- Secure storage of MaxMind API key
- Input validation for IP addresses
- Prevent injection attacks
- HTTPS support (when deployed)

#### 5.5 Maintainability
- Comprehensive logging
- Configuration via environment variables
- Docker support for deployment
- Clear documentation

### 6. Technical Architecture

#### 6.1 Technology Stack
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: Redis
- **MaxMind Library**: maxmind npm package
- **Language**: JavaScript/TypeScript (optional)

#### 6.2 Components
1. **Download Service**: Handles MaxMind DB download
2. **Parser Service**: Parses MMDB and loads to Redis
3. **Lookup Service**: Performs IP to geolocation resolution
4. **API Layer**: Express REST endpoints
5. **Redis Client**: Manages Redis connections

#### 6.3 Data Flow
```
1. Download MaxMind DB → 2. Parse MMDB → 3. Store in Redis
                                              ↓
6. Return JSON Response ← 5. Query Redis ← 4. API Request
```

### 7. Data Requirements

#### 7.1 MaxMind GeoLite2 Database
- Format: MMDB (MaxMind Database)
- Size: ~50-70 MB (compressed), ~200-300 MB (extracted)
- Update frequency: Weekly/Monthly
- License: Free with account registration

#### 7.2 Redis Storage
- Expected records: 3-5 million IP ranges
- Memory requirement: 2-4 GB
- Data structure: Hashes for geolocation data, Sorted Sets for IP ranges
- Persistence: Optional (RDB/AOF)

### 8. Configuration Requirements

#### 8.1 Environment Variables
```
MAXMIND_LICENSE_KEY=<license_key>
MAXMIND_ACCOUNT_ID=<account_id>
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<optional>
PORT=3000
DB_UPDATE_SCHEDULE=0 0 * * 0  # Weekly
```

### 9. Deployment Requirements

#### 9.1 Infrastructure
- Node.js v18+ runtime
- Redis 6.0+ server
- Minimum 4GB RAM
- 1GB disk space for database storage

#### 9.2 Docker Support
- Dockerfile for application
- Docker Compose for full stack (API + Redis)
- Environment configuration

### 10. Testing Requirements

#### 10.1 Unit Tests
- IP validation logic
- Data parsing functions
- Redis operations

#### 10.2 Integration Tests
- API endpoint testing
- Database download and load
- Error handling scenarios

#### 10.3 Performance Tests
- Load testing (1000+ RPS)
- Response time benchmarks
- Memory usage profiling

### 11. Documentation Requirements

- README with setup instructions
- API documentation (endpoints, request/response formats)
- Configuration guide
- Deployment guide
- Troubleshooting guide

### 12. Success Criteria

- Successfully download and load MaxMind GeoLite2 database
- API returns accurate geolocation data for test IP addresses
- Response time meets performance requirements (<50ms)
- Service handles 1000+ concurrent requests
- Zero downtime during database updates
- Complete documentation and deployment guide

### 13. Risks and Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| MaxMind API rate limits | High | Implement retry logic, caching |
| Redis memory overflow | High | Monitor memory, implement data retention policy |
| Database corruption | Medium | Validate downloads, implement rollback |
| IP format variations | Low | Comprehensive input validation |
| Service downtime during updates | Medium | Implement blue-green deployment strategy |

### 14. Timeline (Estimated)

- **Phase 1** (Week 1): Core download and parsing logic
- **Phase 2** (Week 1): Redis integration
- **Phase 3** (Week 2): API endpoints and error handling
- **Phase 4** (Week 2): Testing and optimization
- **Phase 5** (Week 3): Documentation and deployment

### 15. Future Enhancements

- Authentication and API key management
- Rate limiting and quota management
- Support for ASN database
- Bulk IP lookup endpoint
- WebSocket support for real-time lookups
- Monitoring and analytics dashboard
- Caching layer for frequently queried IPs
