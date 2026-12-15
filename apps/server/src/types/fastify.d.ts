import 'fastify'

declare module 'fastify' {
  interface FastifyRequest {
    userAuth?: {
      id: string
      phone: string
      referralCode: string
      membershipExpiresAt: Date | null
    }
    adminAuth?: {
      id: string
      username: string
    }
  }
}
