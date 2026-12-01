import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/../utils/supabase/middleware'
import { PW_RESET_COOKIE, isResetCookieValid } from '@/../utils/auth-rules'

const PUBLIC_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password']

const NEW_PASSWORD_PATH = '/new-password'
const ONBOARDED_COOKIE = 'onboarded'
//Cek path publik
function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  //some mengecek apakah salah satu dari public path it valid
  //pathname === p artinya pathnya persis sama, contohnya /login
  //pathname.startsWith p artinya path yang ada berada di bahwanya seperti /login/tes
}

export async function middleware(request: NextRequest) {
  const { supabaseResponse, supabase, user } = await updateSession(request)
  const { pathname } = request.nextUrl

  if (!user) {
    if (isPublicPath(pathname)) return supabaseResponse
    const url = request.nextUrl.clone()
    if (pathname === NEW_PASSWORD_PATH) {
      url.pathname = '/forgot-password'
      url.search = ''
      return NextResponse.redirect(url)
    }
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }

  if (pathname === NEW_PASSWORD_PATH) {
    const marker = request.cookies.get(PW_RESET_COOKIE)?.value
    if (isResetCookieValid(marker, user.id)) return supabaseResponse
    const url = request.nextUrl.clone()
    url.pathname = '/materi'
    url.search = ''
    return NextResponse.redirect(url)
  }
  if (isPublicPath(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/materi'
    return NextResponse.redirect(url)
  }
  // Tes awal/akhir (/tes/pre, /tes/post) dibuka lewat tautan langsung dan tidak
  // boleh dialihkan ke onboarding, supaya tes awal bisa dikerjakan lebih dulu.
  if (pathname === '/tes' || pathname.startsWith('/tes/')) return supabaseResponse

  const isOnboardingPath = pathname === '/onboarding'

  // Cookie hanya jalan pintas. Nilainya user.id, jadi cookie milik akun lain
  // tidak berlaku untuk user ini.
  let onboarded = request.cookies.get(ONBOARDED_COOKIE)?.value === user.id

  if (!onboarded) {
    const { data: onboarding, error: onboardingError } = await supabase
      .from('quiz_results')
      .select('id, quizzes!inner(kind)')
      .eq('user_id', user.id)
      .eq('quizzes.kind', 'interest')
      .limit(1)

    if (onboardingError) {
      console.error('[middleware] gagal cek onboarding', onboardingError)
      return supabaseResponse
    }

    onboarded = Boolean(onboarding && onboarding.length > 0)

    if (onboarded) {
      supabaseResponse.cookies.set(ONBOARDED_COOKIE, user.id, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      })
    }
  }

  // User yang sudah onboarding tidak boleh mengisi ulang.
  if (isOnboardingPath && onboarded) {
    const url = request.nextUrl.clone()
    url.pathname = '/materi'
    url.search = ''
    const redirect = NextResponse.redirect(url)
    // Cookie sesi hasil updateSession harus ikut terbawa ke respons redirect.
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  // User yang belum onboarding dialihkan ke /onboarding.
  if (!isOnboardingPath && !onboarded) {
    const url = request.nextUrl.clone()
    url.pathname = '/onboarding'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}