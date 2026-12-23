import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import {
  EMPTY,
  Observable,
  of as observableOf,
} from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { BitstreamDataService } from '../core/data/bitstream-data.service';
import { AuthorizationDataService } from '../core/data/feature-authorization/authorization-data.service';
import { FeatureID } from '../core/data/feature-authorization/feature-id';
import { NativeWindowService } from '../core/services/window.service';
import { Bitstream } from '../core/shared/bitstream.model';
import { FileService } from '../core/shared/file.service';
import {
  createFailedRemoteDataObject$,
  createSuccessfulRemoteDataObject$,
} from '../shared/remote-data.utils';
import { bitstreamDownloadRedirectGuard } from './bitstream-download-redirect.guard';
import { ROUTES } from './bitstream-page-routes';

describe('bitstreamDownloadRedirectGuard', () => {
  const contentLink = 'https://rest.api/core/bitstreams/test-uuid/content';
  const contentLinkWithToken = `${contentLink}?authentication-token=token`;

  let router: { navigated: boolean };
  let authService: jasmine.SpyObj<AuthService>;
  let authorizationService: jasmine.SpyObj<AuthorizationDataService>;
  let bitstreamDataService: jasmine.SpyObj<BitstreamDataService>;
  let fileService: jasmine.SpyObj<FileService>;
  let location: jasmine.SpyObj<Location>;

  /**
   * Run the guard and return everything it emitted, so a guard that never emits fails the test
   */
  function runGuard(): boolean[] {
    const emitted: boolean[] = [];
    TestBed.runInInjectionContext(() => {
      const result = bitstreamDownloadRedirectGuard(
        { params: { id: 'test-uuid' } } as unknown as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ) as Observable<boolean>;
      result.subscribe((value) => emitted.push(value));
    });
    return emitted;
  }

  beforeEach(() => {
    const bitstream = Object.assign(new Bitstream(), {
      uuid: 'test-uuid',
      _links: {
        content: { href: contentLink },
        self: { href: 'https://rest.api/core/bitstreams/test-uuid' },
      },
    });

    router = { navigated: true };
    authService = jasmine.createSpyObj('AuthService', { isAuthenticated: observableOf(true) });
    authorizationService = jasmine.createSpyObj('AuthorizationDataService', { isAuthorized: observableOf(true) });
    bitstreamDataService = jasmine.createSpyObj('BitstreamDataService', { findById: createSuccessfulRemoteDataObject$(bitstream) });
    fileService = jasmine.createSpyObj('FileService', { retrieveFileDownloadLink: observableOf(contentLinkWithToken) });
    location = jasmine.createSpyObj('Location', ['assign', 'replace']);

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: authService },
        { provide: AuthorizationDataService, useValue: authorizationService },
        { provide: BitstreamDataService, useValue: bitstreamDataService },
        { provide: FileService, useValue: fileService },
        { provide: NativeWindowService, useValue: { nativeWindow: { location } } },
      ],
    });
  });

  it('should be used by the download route only', () => {
    const guarded = ROUTES.filter((route) => route.canActivate?.includes(bitstreamDownloadRedirectGuard));
    expect(guarded.map((route) => route.path)).toEqual([':id/download']);
  });

  it('should send a logged in user straight to the file with a short-lived token', () => {
    expect(runGuard()).toEqual([false]);
    expect(authorizationService.isAuthorized).toHaveBeenCalledWith(FeatureID.CanDownload, 'https://rest.api/core/bitstreams/test-uuid');
    expect(fileService.retrieveFileDownloadLink).toHaveBeenCalledWith(contentLink);
    expect(location.assign).toHaveBeenCalledOnceWith(contentLinkWithToken);
  });

  it('should send an anonymous user straight to the file', () => {
    authService.isAuthenticated.and.returnValue(observableOf(false));

    expect(runGuard()).toEqual([false]);
    expect(fileService.retrieveFileDownloadLink).not.toHaveBeenCalled();
    expect(location.assign).toHaveBeenCalledOnceWith(contentLink);
  });

  it('should keep the current page in the browser history', () => {
    runGuard();
    expect(location.replace).not.toHaveBeenCalled();
  });

  it('should leave the first page load to the download page', () => {
    router.navigated = false;

    expect(runGuard()).toEqual([true]);
    expect(bitstreamDataService.findById).not.toHaveBeenCalled();
    expect(location.assign).not.toHaveBeenCalled();
  });

  it('should leave a user without download rights to the download page', () => {
    authorizationService.isAuthorized.and.returnValue(observableOf(false));

    expect(runGuard()).toEqual([true]);
    expect(location.assign).not.toHaveBeenCalled();
  });

  it('should leave a bitstream that cannot be loaded to the download page', () => {
    bitstreamDataService.findById.and.returnValue(createFailedRemoteDataObject$('Unauthorized', 401));

    expect(runGuard()).toEqual([true]);
    expect(location.assign).not.toHaveBeenCalled();
  });

  it('should open the download page when no download link is available', () => {
    fileService.retrieveFileDownloadLink.and.returnValue(EMPTY);

    expect(runGuard()).toEqual([true]);
    expect(location.assign).not.toHaveBeenCalled();
  });
});
