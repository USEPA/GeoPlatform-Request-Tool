import {Component, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import {BehaviorSubject, from, iif, Observable, of, switchMap, take} from 'rxjs';
import {catchError, finalize, map, share, tap} from 'rxjs/operators';
import {MatSnackBar} from '@angular/material/snack-bar';
import {environment} from '../../environments/environment';
import {ActivatedRoute} from '@angular/router';
import {fromPromise} from "rxjs/internal/observable/innerFrom";
import {MatCard, MatCardSubtitle, MatCardTitle} from "@angular/material/card";
import {MatError, MatFormField, MatHint, MatInput, MatLabel} from "@angular/material/input";
import {MatOption, MatSelect} from "@angular/material/select";
import {AsyncPipe} from "@angular/common";
import {MatButton} from "@angular/material/button";

interface Response {
  id: number;
  name: string;
}

declare const grecaptcha: any;

@Component({
    selector: 'app-request-form',
    templateUrl: './request-form.component.html',
    styleUrls: ['./request-form.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    MatCard,
    MatCardTitle,
    MatCardSubtitle,
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatError,
    MatHint,
    MatSelect,
    MatOption,
    AsyncPipe,
    MatButton,
    MatInput
  ]
})
export class RequestFormComponent implements OnInit {
  submitting: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);
  responses!: Observable<Response[]>;
  requestForm: FormGroup = new FormGroup({
    first_name: new FormControl(null, Validators.required),
    last_name: new FormControl(null, Validators.required),
    email: new FormControl(null, [Validators.required, Validators.email]),
    organization: new FormControl(null, Validators.required),
    response: new FormControl(null, Validators.required),
    recaptcha: new FormControl(null)
  });

  constructor(public http: HttpClient, public matSnackBar: MatSnackBar, private activatedRoute: ActivatedRoute) {
  }

  ngOnInit() {
    this.setResponses()
  }

  setResponses() {
    this.requestForm.controls.response.disable();
    const queryParams = this.activatedRoute.snapshot.queryParamMap;
    const params = {
      is_disabled: false,
      id_in: queryParams.has('response') ? queryParams.get('response') : ''
    };
    this.responses = this.getResponseChoices(params).pipe(
      tap(r => {
        if (r.length === 1) {
          this.requestForm.patchValue({response: r[0].id});
        }
      }),
      finalize(() => this.requestForm.controls.response.enable()),
    );
  }

  getResponseChoices(params: any = {}): Observable<Response[]> {
    return this.http.get<Response[]>(
      `${environment.local_service_endpoint}/v1/responses/`,
      {params}
    ).pipe(
      switchMap(r => iif(() => r.length === 0 && Object.keys(params).length > 0,
        this.getResponseChoices(),
        of(r)))
    );
  }

  submit() {
    this.matSnackBar.dismiss();
    this.submitting.next(true);
    this.getRecaptureToken().pipe(
      switchMap(() => this.submitForm()),
      finalize(() => this.submitting.next(false)),
      catchError(e => {
        const message = e.error.details ? e.error.details.join(', ') : 'Error';
        return of(this.matSnackBar.open(message, 'Dismiss', {
          verticalPosition: 'top',
          // duration: 8000,
          panelClass: ['snackbar-error']
        }));
      })
    ).subscribe();
  }

  getRecaptureToken(): Observable<void> {
    // new way of getting recaptcha token into form
    return new Observable((obs) => {
      grecaptcha.ready(() => {
        grecaptcha.execute(environment.recaptcha_siteKey, {action: 'submit'}).then((token: string) => {
          this.requestForm.patchValue({recaptcha: token});
          obs.next();
          obs.complete();
        }, () => obs.error({error: {details: ['Unable to verify reCAPTCHA. Please try again.']}}));
      });
    });
  }

  submitForm() {
    return this.http.post(`${environment.local_service_endpoint}/v1/account/request/`, this.requestForm.value).pipe(
      tap(response => {
        this.matSnackBar.open('Request has been successfully submitted', 'Dismiss', {
          panelClass: ['snackbar-success'],
          verticalPosition: 'top'
        });
        this.requestForm.reset();
      })
    );
  }
}
